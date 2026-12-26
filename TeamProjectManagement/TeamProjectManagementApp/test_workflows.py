"""Integration tests for the requests made by the React screens."""
import tempfile

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase

from .models import Membership, Notification, Task, Team


class AccountTests(TestCase):
    def test_csrf_registration_login_session_and_logout(self):
        browser = Client(enforce_csrf_checks=True)
        user = {"username": "Taylor", "email": "taylor@example.com", "password": "Lotus+Skies+3821"}

        def post(path, data):
            token = browser.get("/api/csrf/").json()["csrfToken"]
            return browser.post("/api/" + path + "/", data, content_type="application/json",
                                HTTP_X_CSRFTOKEN=token)

        self.assertEqual(browser.get("/api/me/").status_code, 401)
        self.assertEqual(browser.post("/api/register/", user).status_code, 403)
        self.assertEqual(post("register", user).status_code, 201)
        self.assertEqual(post("register", user).status_code, 409)
        self.assertEqual(post("login", user).status_code, 200)
        self.assertEqual(browser.get("/api/me/").json()["username"], "Taylor")
        self.assertEqual(post("logout", {}).status_code, 200)
        self.assertEqual(browser.get("/api/me/").status_code, 401)


class WorkspaceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_user(username="Robin")
        cls.member = User.objects.create_user(username="Mira")
        cls.other = User.objects.create_user(username="Alex")
        cls.team = Team.objects.create(team_name="Studio", description="Design")
        Membership.objects.create(team=cls.team, user=cls.owner, status="approved", role="leader")
        Membership.objects.create(team=cls.team, user=cls.member, status="approved")
        cls.base = f"/api/teams/{cls.team.pk}/"
        cls.values = {"task_name": "Layouts", "description": "Design a homepage",
                      "assigned_to": cls.member.pk, "deadline": "2030-08-04T12:00:00Z"}

    def setUp(self):
        self.client.force_login(self.owner)

    def post(self, url, values=None, expected=200):
        response = self.client.post(url, values or {}, content_type="application/json")
        self.assertEqual(response.status_code, expected, response.content)
        return response.json()

    def make_task(self):
        data = self.post(self.base + "create-task/", self.values, 201)
        return f"/api/tasks/{data['id']}/"

    def test_join_review_leave_and_rejoin(self):
        self.client.force_login(self.other)
        request = self.post("/api/send-request/", {"team_id": self.team.id}, 201)
        self.post("/api/send-request/", {"team_id": self.team.id}, 409)
        row = self.client.get("/api/my-requests/").json()["requests"][0]
        self.assertEqual(row["id"], request["id"])
        self.assertEqual(row["team_id"], self.team.id)
        self.assertEqual(self.client.get(self.base + "members/").status_code, 403)
        self.client.force_login(self.owner)
        self.post(f"/api/memberships/{row['id']}/approve/")
        self.post(f"/api/memberships/{row['id']}/approve/", expected=409)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(self.base + "members/").status_code, 200)
        self.post(self.base + "leave/")
        self.assertEqual(self.client.get(self.base).status_code, 403)
        self.post("/api/send-request/", {"team_id": self.team.id}, 201)

    def test_rejected_join_can_ask_again(self):
        self.client.force_login(self.other)
        req = self.post("/api/send-request/", {"team_id": self.team.id}, 201)
        self.client.force_login(self.owner)
        self.post(f"/api/memberships/{req['id']}/reject/")
        self.client.force_login(self.other)
        self.assertTrue(self.client.get("/api/explore-teams/").json()["teams"])
        self.post("/api/send-request/", {"team_id": self.team.id}, 201)

    def test_member_permissions_and_invalid_assignees(self):
        self.post(self.base + "create-task/", {**self.values, "assigned_to": self.other.pk}, 400)
        self.post(self.base + "create-task/", {**self.values, "deadline": "bad"}, 400)
        self.post(self.base + "leave/", expected=400)
        self.client.force_login(self.member)
        self.post(self.base + "create-task/", self.values, 403)
        self.post("/api/tasks/", {**self.values, "team_id": self.team.pk}, 403)
        self.post(self.base + "projects/", {"name": "Alpha"}, 403)
        self.post(self.base + "meetings/", expected=403)
        self.assertEqual(self.client.get(self.base + "join-requests/").status_code, 403)

    def test_project_assignment_and_removal_keep_task(self):
        project = self.post(self.base + "projects/", {"name": "Launch"}, 201)
        other = Team.objects.create(team_name="Other", description="Second team")
        foreign = other.projects.create(name="Outside")
        self.post(self.base + "create-task/", {**self.values, "project_id": foreign.id}, 400)
        task = self.post(self.base + "create-task/", {**self.values, "project_id": project["id"]}, 201)
        self.assertEqual(task["project_name"], "Launch")
        self.assertEqual(self.client.delete(f"/api/projects/{project['id']}/").status_code, 200)
        self.assertIsNone(Task.objects.get(pk=task["id"]).project_id)

    def test_review_revisions_and_history(self):
        base = self.make_task()
        self.assertTrue(Notification.objects.filter(user=self.member, title="Task assigned").exists())
        self.post(base + "submit/", {"description": "Wrong account"}, 403)
        self.client.force_login(self.member)
        self.post(base + "update-status/", {"status": "completed"}, 400)
        self.post(base + "update-status/", {"status": "inprogress"})
        sub = self.post(base + "submit/", {"description": "Draft"}, 201)
        self.post(base + "submit/", {"description": "Duplicate"}, 409)
        self.assertFalse(self.client.get("/api/task-history/").json()["tasks"])
        self.post(base + "review/", expected=403)
        self.client.force_login(self.owner)
        review = {"submission_id": sub["id"], "review_status": "rejected"}
        self.post(base + "review/", review, 400)
        self.post(base + "review/", {**review, "feedback": "Update the header"})
        self.client.force_login(self.member)
        self.assertEqual(self.client.get(base).json()["status"], "inprogress")
        revision = self.post(base + "submit/", {"description": "New header"}, 201)
        self.client.force_login(self.owner)
        self.post(base + "review/", {"submission_id": revision["id"], "review_status": "approved"})
        self.client.force_login(self.member)
        self.assertEqual(len(self.client.get("/api/task-history/").json()["tasks"]), 1)
        self.assertEqual(len(self.client.get(base).json()["submissions"]), 2)

    def test_upload_download_and_removal(self):
        base = self.make_task()
        with tempfile.TemporaryDirectory() as folder, self.settings(MEDIA_ROOT=folder):
            self.client.force_login(self.member)
            upload = SimpleUploadedFile("notes.txt", b"team notes")
            result = self.client.post(base + "attachments/", {"file": upload})
            self.assertEqual(result.status_code, 201)
            url = result.json()["url"]
            self.client.force_login(self.other)
            self.assertEqual(self.client.get(url).status_code, 403)
            self.assertEqual(self.client.delete(url).status_code, 403)
            self.client.force_login(self.owner)
            response = self.client.get(url)
            self.assertEqual(b"".join(response.streaming_content), b"team notes")
            response.close()
            with self.captureOnCommitCallbacks(execute=True):
                self.assertEqual(self.client.delete(url).status_code, 200)
            self.assertEqual(self.client.get(url).status_code, 404)

    def test_personal_notifications_and_removal(self):
        base = self.make_task()
        note = Notification.objects.filter(user=self.member).first()
        self.post(f"/api/notifications/{note.id}/read/", expected=404)
        row = self.team.memberships.get(user=self.member)
        self.post(self.base + f"remove-member/{row.id}/")
        self.client.force_login(self.member)
        self.assertFalse(self.client.get("/api/my-tasks/").json()["tasks"])
        self.assertEqual(self.client.get(base).status_code, 403)
        self.post("/api/notifications/read-all/")
        self.assertFalse(self.member.notifications.filter(is_read=False).exists())
