# Grove · A guide to the project

Start with `py start.py` from your project root. Open **http://127.0.0.1:5173**. Sign in or create your account. Select **Create a team** and give it a name and description. As the creator you are the team leader. To add a teammate, have them open **Teams → Explore** and request to join. Accept the request under **Members**, then choose **New task**.

## 1. Follow the New task button

Imagine assigning “Design the login page” to Mira. One action passes through six parts of the project.

| Step | Where to look | What happens |
| --- | --- | --- |
| 1. Open the form | `frontend/src/pages/TeamPage.jsx` | The click calls `setEditor({ type: "task" })`. React runs the component again. The editor value now matches the condition that shows `TaskForm`. |
| 2. Read the fields | `frontend/src/components/Forms.jsx` | `Editor` prevents a normal page reload and reads the form. `TaskForm` turns the selected member and project into numbers, and the local deadline into an ISO timestamp. |
| 3. Send the request | `frontend/src/api.js` | The browser fetches a CSRF token and sends JSON with the session cookie. For team 4 the address is `POST /api/teams/4/create-task/`. |
| 4. Find the Python code | Both Django `urls.py` files | The project router strips `api/`. The app router captures 4 as `team_id` and calls `create_team_task` in `tasks.py`. |
| 5. Check and write | `helpers.py`, `tasks.py`, `models.py` | Django checks the leader role. It confirms that the project belongs to this team and the assignee is an approved member. It saves the task, records activity, and sends an inbox notification to a different assignee. |
| 6. Show the result | `App.jsx`, `hooks.js`, `TaskList.jsx` | The form calls `changed()`. That increments a number called `version`. `useData` notices the new number, fetches the updated records, and the board shows the new card. |

Here is an example of the JSON sent by the form. The numbers are example database IDs. The form chooses the real ones.

```json
{
  "task_name": "Design the login page",
  "description": "Make the username and password labels readable on a phone.",
  "project_id": 7,
  "assigned_to": 12,
  "priority": "high",
  "deadline": "2030-01-18T11:30:00.000Z"
}
```

The `assigned_to` value is the **user ID**. Approving or removing someone uses a **membership ID**. A person can belong to many teams and have a different membership record in each one.

### Trace it yourself

In your browser, open Developer Tools → Network → Fetch/XHR. Create a task. Find `create-task/`, inspect its request body and its JSON response, then find the following request to `tasks/`. That last request explains why the card appears without reloading the whole page.

## 2. React concepts in this code

| Concept | Example from this app | What it means |
| --- | --- | --- |
| Component | `<TaskList tasks={filtered} />` | A function that describes part of the screen. It can be reused on the homepage and My tasks. |
| JSX | `<h1>{title}</h1>` | HTML-like syntax in JavaScript. The braces evaluate a JavaScript expression. |
| Props | `tasks`, `changed`, `close` | A parent supplies a value or function to a child. The child can call the function to notify its parent. |
| State | `const [query, setQuery] = useState("")` | A component remembers the search text. Updating it causes React to calculate the screen again. |
| Event | `onClick`, `onChange`, `onSubmit` | A browser action calls your function. Pass the function to React so it runs at the right time. |
| Conditional rendering | `leader && <button>…</button>` | The button is visible only to a leader. Django checks the role separately on every privileged write. |
| Arrays | `tasks.filter(...)` and `tasks.map(...)` | Filter chooses the matching records. Map turns each one into a card or row. A stable `key` helps React track the same item after an update. |
| Effect | `useEffect(..., [paths, version])` | Run a side effect such as a request when the URL or refresh number changes. Cleanup prevents old responses from replacing a newer screen. |
| Custom hook | `useData` and `useAction` | Reusable React functions for loading records and submitting changes. A failed write keeps the form open with an error. |
| Router | `/teams/:id` and `useParams()` | For `/teams/4`, React gives the page the string `"4"`. Django converts the matching API path segment to an integer. |
| Query string | `/teams/4?tab=members` | The route opens the team. The query string chooses the Members tab. You can bookmark a specific tab. |
| Async code | `await api(...)` | The function pauses while the browser waits for Django. Other parts of the page can keep responding. |

Try this small change first. Open `frontend/src/pages/HomePage.jsx`, find “Up next” and replace it with “My deadlines”. Save the file with the app running. Vite updates the screen. Then change `active.slice(0, 6)` to `active.slice(0, 3)` to show fewer tasks. The database still holds all of them.

## 3. Every frontend file

All paths in this section start in `frontend/`. To follow the application in execution order, start with the first three rows.

| File | What it contains and why it exists |
| --- | --- |
| `index.html` | The HTML shell with a single root element. It loads `src/main.jsx` and points the browser to the favicon. |
| `src/main.jsx` | React's entry point. It imports the stylesheet and mounts `App` inside the root. Strict Mode can run an effect twice in development to expose missing cleanup. |
| `src/App.jsx` | Owns the session and routes. It asks Django who is signed in, chooses the authentication or workspace screens, refreshes shared records, polls the inbox and displays short success messages. |
| `src/api.js` | The shared request function. It prefixes paths with `/api/`, gets a CSRF token before a write, sends the session cookie, preserves file uploads and reports failures. |
| `src/hooks.js` | `useData` loads one or more URLs, separated by a vertical bar when fetched together. `useAction` connects an asynchronous action to its busy state and error message. |
| `src/format.js` | Human-readable task states, date and time display, overdue checks, web link checks, and conversion to a local date input. |
| `src/pages/AuthPage.jsx` | Login and registration share one form component. The `registering` prop adds email and password rules. A successful registration returns you to sign-in. |
| `src/pages/HomePage.jsx` | The dashboard counts open, late and completed work. It displays your next assignments, teams and upcoming meetings. Overdue is a subset of open tasks. |
| `src/pages/TeamsPage.jsx` | Team directory, search, creation, join requests and your request history. The server excludes teams you already belong to or have applied to. |
| `src/pages/TeamPage.jsx` | Each team's board, list, projects, members, approval queue, meetings and activity tabs. It chooses which editor to open and which leader controls to display. |
| `src/pages/MyTasksPage.jsx` | Personal assignments across teams. Combines text, team and status filters. Completed work comes from the task history endpoint. |
| `src/pages/TaskPage.jsx` | One task's description, due date, assignee, work submission, feedback, discussion and uploads. The smaller functions `Work`, `Discussion` and `Files` each handle one part. |
| `src/pages/InboxPage.jsx` | Your notices. Filter unread messages, mark one or all read, remove a notice or follow its team link. |
| `src/components/Shell.jsx` | Shared sidebar, account details, team shortcuts, mobile menu, top bar, refresh and sign-out. The selected page is passed in as `children`. |
| `src/components/UI.jsx` | Reusable buttons' icons, avatars, badges, headings, loading and empty states, dialogs, search and progress bars. `Modal` uses the browser's dialog element. |
| `src/components/Forms.jsx` | Editors for teams, projects, tasks and meetings. Each prepares its own data. The shared `Editor` handles submit, cancel, errors and saving. |
| `src/components/TaskList.jsx` | Builds clickable task rows and the four-column board. The board groups cards by status. Open a card to move it through the workflow. |
| `src/components/shapes.js` | SVG shape data for the Lucide icons in use. `Icon` renders each shape. Use a name from this file when adding an icon. |
| `src/index.css` | Colors, fonts, spacing, forms, board, navigation and responsive layouts. Start at `:root` to change the palette. Media queries near the end adjust smaller screens. |
| `src/api.test.js` | Node tests with simulated HTTP responses. Checks CSRF, failed requests, JSON encoding and browser-managed upload boundaries. |
| `src/format.test.js` | Tests time conversion, overdue logic, valid meeting links and the four stages. Run both test files with `npm test`. |
| `public/favicon.svg` | The leaf mark in the browser tab and Grove wordmark. |
| `public/grove.svg` | A scalable landscape illustration used by the login panel and dashboard header. |
| `package.json` | Lists React, React Router, Vite and the development tools. Its scripts start, test, lint, build or preview the frontend. |
| `package-lock.json` | The npm dependency tree and exact versions. `npm ci` uses this to reproduce the installation. Let npm manage it. |
| `vite.config.js` | Sends browser requests beginning with `/api` to Django on port 8000 during development and local preview. |
| `eslint.config.js` | Rules for JavaScript, React hooks and component reloads. Run `npm run lint` to check the code. |
| `LUCIDE-LICENSE.txt` | The required credits and permissions for Lucide and the underlying Feather icons. |
| `.gitignore` | Excludes installed packages, local editor files, logs and built output. |

The uploaded version had separate login and signup files and a long homepage with embedded CSS. These now share `AuthPage.jsx`, reusable components and a separate stylesheet. The old Vite starter images and unused starter stylesheet have been removed.

## 4. Every Python and project file

### At the top level

| File | What it does |
| --- | --- |
| `start.py` | Creates the Python environment, installs dependencies on the first run, applies migrations and starts both local servers. It backs up an existing SQLite database before the first project migration. Use `--check` to run the test suite. |
| `README.md` | Installation, account setup, verification commands, data transfer and troubleshooting. |
| `PROJECT_GUIDE.md` | This walkthrough and file map. |
| `.gitignore` | Keeps private keys, SQLite files, uploads, caches and installed packages out of commits. |

### Inside the first TeamProjectManagement folder

| File | What it does |
| --- | --- |
| `manage.py` | Django's command entry point. Commands include `migrate`, `runserver`, `test` and `createsuperuser`. |
| `requirements.txt` | The supported Django version range for pip. SQLite support comes with Python. |
| `.gitignore` | Extra Python-specific exclusions inherited from your project. |
| `TeamProjectManagement/__init__.py` | Marks the settings directory as a Python package. |
| `TeamProjectManagement/settings.py` | Chooses installed apps, middleware, SQLite, session cookies, private upload locations and trusted development origins. A local key is generated on first use. |
| `TeamProjectManagement/urls.py` | Directs `/admin/` to Django admin and `/api/` to the app router. |
| `TeamProjectManagement/asgi.py` | Entry point for servers using the asynchronous ASGI interface. |
| `TeamProjectManagement/wsgi.py` | Entry point for servers using the synchronous WSGI interface. |

### Inside TeamProjectManagementApp

This folder contains the business rules. The original large views file was split by feature to make each action easier to find.

| File | What it does |
| --- | --- |
| `__init__.py` | Makes the app a Python package. |
| `apps.py` | Identifies the Django app and its configuration. |
| `models.py` | Defines the database tables, fields, relationships and membership constraint. The table below explains each model. |
| `urls.py` | Maps 42 API paths to Python functions. The name of a path is used by `reverse()` in tests and by the attachment download link. |
| `views.py` | Registration, password validation, sign-in, sign-out, current account and CSRF token. Django handles password hashing and sessions. |
| `helpers.py` | The shared `@endpoint` decorator checks methods and login, wraps writes in a transaction and converts expected failures to JSON. Other helpers validate inputs, check team roles, record activity and create notifications. |
| `teams.py` | Creates teams and leader memberships, handles discovery, membership approvals, leaving and removal, and manages projects and the activity feed. |
| `tasks.py` | Builds the JSON task objects, lists assignments, validates projects and assignees, changes status, accepts submissions and records review decisions. |
| `collaboration.py` | Handles comments, private file access, meeting schedules and each user's inbox. A download requires current team membership. |
| `admin.py` | Registers all ten app models in Django admin. Use this to inspect records during development. |
| `tests.py` | Original routing and workflow tests, updated to distinguish work under review from approved work. |
| `test_workflows.py` | Additional Django tests for sessions with CSRF, membership changes, leader permissions, projects, revisions, notifications and file downloads. |
| `migrations/__init__.py` | Marks the migration folder as a package so Django can discover its steps. |
| `migrations/0001_initial.py` | Creates the first Team table. |
| `migrations/0002_membership.py` | Links a user to a team with a role. |
| `migrations/0003_membership_status.py` | Adds membership approval status. |
| `migrations/0004_tasks.py` | Introduces the original tasks table. |
| `migrations/0005_alter_membership_status_meeting_notification.py` | Adds meetings, notifications and the option to leave a team. |
| `migrations/0006_alter_membership_role_alter_membership_status_and_more.py` | Renames Tasks to Task, updates relationships, and adds comments, attachments, activity and submissions. |
| `migrations/0007_projects_and_review.py` | Adds projects and the review stage, normalizes old membership data and prevents duplicate pending or approved memberships for one user and team. |

Django creates runtime files as you use the app. `db.sqlite3` stores the accounts and project records you create. `private_uploads/` holds actual files, while the database holds their names and owners. `.development-key` contains the private local Django key. These files stay on your machine.

## 5. How the database fits together

| Model | Example record | Relationship |
| --- | --- | --- |
| Django User | Mira | Built-in identity shared across teams. |
| Team | Studio North | Owns projects, tasks, meetings, memberships and activity records. |
| Membership | Mira is an approved member | Connects one user to one team with a role and a status. |
| Project | Website launch | Groups the team's tasks. Removing a project keeps the tasks and clears their project reference. |
| Task | Review homepage designs | Has a team, optional project, optional assignee, creator, priority, deadline and status. |
| TaskSubmission | Mira's first draft | A task can have several attempts. Every attempt preserves its own feedback and review decision. |
| Comment | “Please check the header” | Belongs to a task and records who wrote it. |
| Attachment | homepage.pdf | Keeps the file reference, task, uploader and time. Attachments are shared at task level across revisions. |
| Meeting | Friday design review | Belongs to a team and can contain an external meeting link. |
| Notification | “Review needed” | Belongs to one recipient. Marking it read affects only that person's inbox. |
| ActivityLog | “Mira submitted the design” | Belongs to a team and optionally points to a task. The team screen shows the latest 200 events. |

A **foreign key** stores the identity of another record. In `Task`, the `team` foreign key has `related_name="tasks"`. That lets you read the relationship in both directions.

```python
task.team.team_name                  # From one task to its team
team.tasks.all()                     # From a team to its tasks
team.tasks.filter(status="review")   # Work waiting for approval
```

## 6. What each role can do

| Action | Team member | Team leader |
| --- | --- | --- |
| Browse team tasks, meetings and activity | Yes | Yes |
| Comment and upload task files | Yes | Yes |
| Delete an attachment | Own uploads | Any team upload |
| Create projects, assign tasks and schedule meetings | No | Yes |
| Start a task | Own assignment | Any team task |
| Submit work | Own assignment | Own assignment |
| Approve work, request revisions or reopen a completed task | No | Yes |
| Approve or remove members | No | Yes |
| Leave the team | Yes, after outstanding reviews are resolved | Leaders stay with their team |

A user who creates a team becomes its leader. That same user can be an ordinary member elsewhere. If a leader assigns a task to themselves, the current rules allow that leader to review it too. Use two accounts to try independent review.

### Task states

| What you see | Database value | What changes it |
| --- | --- | --- |
| To do | `pending` | A leader creates the task or the assignee or leader moves it back. |
| In progress | `inprogress` | Someone starts work, the leader requests changes or reopens completed work. |
| In review | `review` | The assignee submits work. The previous submission remains in the history. |
| Completed | `completed` | A leader approves the pending submission. Django sets the completion timestamp. |

The board calculates completion as approved tasks divided by all tasks matching the current filters. Three approved tasks out of five produce 60%. A task waiting for feedback stays out of the completed count.

## 7. Practice and debugging

Start by following one action in each direction.

1. **React to Django.** Open `TeamsPage.jsx` and find `join`. Follow `api("send-request/", ...)` into the app router, then into `send_request` and `apply_to_team` in `teams.py`. The new Membership defaults to pending.
2. **Django to React.** Find `task_info` in `tasks.py`. Search for `assigned_to_username` in `TaskList.jsx` and `TaskPage.jsx`. That is how the assignee's name reaches a card and its details.
3. **Practice a filter.** In `MyTasksPage.jsx`, add a checkbox for high-priority tasks. Store its value with `useState`, then add a condition to the existing `filter`. Test with a high-priority and a low-priority task assigned to you.
4. **Trace a failure.** Request changes without feedback. The API returns a 400 response, `api.js` turns it into an error, and `useAction` keeps the form visible. Enter feedback and try again.

When debugging, look at the HTTP status first. A 400 usually means a field needs correction. A 401 means the session is missing or expired. A 403 means the action is denied or the CSRF check failed. A 404 means the record or address was not found. A 409 means the action conflicts with existing data. For a 500, read the Python exception in the backend terminal.

For a complete local check, run `py start.py --check` from the project root. For the eight standalone JavaScript tests alone, run `npm test` in `frontend/`.
