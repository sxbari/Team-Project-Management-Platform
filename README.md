# Grove · Team Project Management Platform

Grove is a local development version of the Django and React team project. A leader creates a team, groups tasks into projects, approves members and reviews work. Members join teams, submit assignments, share files and discuss changes.

Read [the file-by-file guide](PROJECT_GUIDE.md) to learn how the screens, API routes and database fit together.

## Start on Windows

Use Python 3.12+ and Node.js 22.13+ with npm. In VS Code open your repository, select **Terminal → New Terminal** and run the following command in the folder containing `start.py`.

```powershell
py start.py
```

Use `python` if that is your Python command. On macOS or Linux use `python3 start.py`.

1. On first launch the script creates the Python environment, installs missing dependencies and applies database migrations. Package installation needs internet access.
2. Wait for both servers to start. Open [the app](http://127.0.0.1:5173) and sign in with an existing account or click **Create account**.
3. Choose **Create a team**. Its creator becomes the leader. A teammate can use **Teams → Explore → Request to join**. Approve them from the team's **Members** tab.
4. Use **Projects → New project** to group tasks. Use **New task** to set a deadline, priority and assignee. Members can open tasks, upload files, discuss work and submit it for review.
5. A leader opens the **In review** card to approve it or request changes. The member's completed work appears under **My tasks → Completed**.
6. To stop both servers, press **Ctrl+C**. Your accounts and work remain in `TeamProjectManagement/db.sqlite3`. The app creates no default accounts.

The launcher starts Django without automatic Python reload. Restart after changing Python. Vite reloads frontend edits automatically. To refresh dependencies explicitly, run `py start.py --install`.

## Check the project

```powershell
py start.py --check
```

This runs Django's checks, checks for missing migrations, runs the Django tests in a temporary database, runs the Node tests, lints React, then builds the frontend. It stops at the first failing command. The React build appears in `frontend/dist/`.

## Manual development setup

Use this route for Django's automatic reload. Run these commands from the project root in PowerShell.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r TeamProjectManagement\requirements.txt
cd TeamProjectManagement
..\.venv\Scripts\python.exe manage.py migrate
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

In a second terminal at the project root, run the following.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open [React](http://127.0.0.1:5173). Django serves the API on port 8000. A 404 at the backend root is expected. To manage records through [Django admin](http://127.0.0.1:8000/admin/), create a superuser from the backend folder with `..\.venv\Scripts\python.exe manage.py createsuperuser`. A team leader is a role inside one team. Admin access is a separate Django permission.

## Keeping your existing data

The launcher uses the existing `TeamProjectManagement/db.sqlite3` in this folder. When it detects an existing database awaiting migration 0007, it backs it up to a private user folder before migrating and prints the path. Your uploaded files should be backed up separately. If an older version stored uploads in `TeamProjectManagement/task_attachments/`, copy that folder under `TeamProjectManagement/private_uploads/` without replacing any newer files.

Migration 0007 preserves old tasks without a project, moves pending submissions to review, normalizes old membership status values, and marks duplicate active memberships as left. The migration keeps those membership rows. Its data changes do not automatically reverse.

## If setup stops

| Symptom | Check |
| --- | --- |
| Python or npm is missing | Restart your terminal after installation. Run `py --version`, `node --version` and `npm.cmd --version`. |
| Package download failed | Check connectivity to PyPI and npm, then rerun with `--install`. The included lockfile is from the original frontend. |
| A port is occupied | Stop an earlier copy of the app before retrying. The expected ports are 8000 and 5173. |
| React reports a server error | Check the Django terminal output. Use the React URL on port 5173 consistently and allow cookies. |
| A submission or request is missing | Use the refresh icon. Inbox polling runs every 30 seconds while the tab is visible. |
| Your editor shows a missing Django import | Choose the project's `.venv` interpreter in VS Code. |

## Scope

The Django server and Vite setup are for local development. The application uses in-app notifications, local file storage and externally supplied meeting links. Hosting, email delivery and video conferencing infrastructure are outside this package. A public deployment needs its own secret key, approved hosts, HTTPS, protected storage, backups, static file hosting and a production application server. Keep local secrets, databases, private uploads and virtual environments out of Git.
