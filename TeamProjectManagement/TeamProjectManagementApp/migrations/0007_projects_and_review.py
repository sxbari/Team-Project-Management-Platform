from django.db import migrations, models


def normalize_existing_rows(apps, schema_editor):
    Membership = apps.get_model("TeamProjectManagementApp", "Membership")
    Task = apps.get_model("TeamProjectManagementApp", "Task")
    Submission = apps.get_model("TeamProjectManagementApp", "TaskSubmission")
    db = schema_editor.connection.alias
    rows = Membership.objects.using(db)
    rows.filter(status="Pending").update(status="pending")
    # Keep every historical row. Prefer an approved leader, then approved members.
    active = rows.filter(status__in=["approved", "pending"])
    duplicates = (active.values("team_id", "user_id")
                  .annotate(total=models.Count("id")).filter(total__gt=1))
    for pair in list(duplicates):
        group = active.filter(team_id=pair["team_id"], user_id=pair["user_id"])
        keep = max(group, key=lambda row: (
            row.status == "approved", row.role.lower() == "leader", row.pk
        ))
        group.exclude(pk=keep.pk).update(status="left")
    waiting = Submission.objects.using(db).filter(review_status="pending")
    Task.objects.using(db).filter(pk__in=waiting.values("task_id")).update(
        status="review", completed_at=None
    )


class Migration(migrations.Migration):
    dependencies = [
        ("TeamProjectManagementApp", "0006_alter_membership_role_alter_membership_status_and_more")
    ]
    operations = [
        migrations.CreateModel(
            name="Project",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=100)),
                ("description", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("team", models.ForeignKey(on_delete=models.CASCADE, related_name="projects", to="TeamProjectManagementApp.team")),
            ],
        ),
        migrations.AddField(
            model_name="task", name="project",
            field=models.ForeignKey(blank=True, null=True, on_delete=models.SET_NULL, related_name="tasks", to="TeamProjectManagementApp.project"),
        ),
        migrations.AlterField(
            model_name="task", name="status",
            field=models.CharField(choices=[("pending", "Pending"), ("inprogress", "In Progress"),
                                           ("review", "In review"), ("completed", "Completed")],
                                   default="pending", max_length=20),
        ),
        migrations.RunPython(normalize_existing_rows, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="membership",
            constraint=models.UniqueConstraint(
                fields=["team", "user"], condition=models.Q(status__in=["approved", "pending"]),
                name="one_active_membership"
            ),
        ),
    ]
