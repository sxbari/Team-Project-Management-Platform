"""Local launcher. Run python start.py --help for options."""
import argparse
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
from contextlib import closing
import subprocess
import sys
import time
import venv


ROOT = Path(__file__).resolve().parent
BACK = ROOT / "TeamProjectManagement"
FRONT = ROOT / "frontend"
ENV = ROOT / ".venv"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
VITE = FRONT / "node_modules/vite/bin/vite.js"


def run(folder, *command):
    subprocess.run(command, cwd=folder, check=True)


def back_up_before_upgrade():
    """Save a consistent copy before applying the project and review migration."""
    database = BACK / "db.sqlite3"
    if not database.is_file() or not database.stat().st_size:
        return
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as source:
        table = source.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'django_migrations'"
        ).fetchone()
        if table and source.execute(
            "SELECT 1 FROM django_migrations WHERE app = ? AND name = ?",
            ("TeamProjectManagementApp", "0007_projects_and_review"),
        ).fetchone():
            return
        folder = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / ".team-project-backups"
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=folder, prefix="before-upgrade-", suffix=".sqlite3", delete=False) as blob:
            backup = Path(blob.name)
        with closing(sqlite3.connect(backup)) as target:
            source.backup(target)
        print(f"Database backup saved to {backup}", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Run the Grove development workspace.")
    parser.add_argument("--check", action="store_true", help="Test Django, lint React and build the frontend")
    parser.add_argument("--install", action="store_true", help="Refresh installed dependencies")
    args = parser.parse_args()
    node, npm = shutil.which("node"), shutil.which("npm")
    if sys.version_info < (3, 12) or not node or not npm:
        sys.exit("Install Python 3.12+ and Node.js 22.13+ with npm, then restart your terminal.")
    if not PYTHON.exists():
        print("Creating the Python environment…", flush=True)
        venv.create(ENV, with_pip=True)
    check = subprocess.run([PYTHON, "-c", "import django"], capture_output=True)
    if args.install or check.returncode:
        run(BACK, PYTHON, "-m", "pip", "install", "-r", "requirements.txt")
    if args.install or not VITE.exists():
        run(FRONT, npm, "ci", "--no-audit", "--no-fund")
    if args.check:
        run(BACK, PYTHON, "manage.py", "check")
        run(BACK, PYTHON, "manage.py", "makemigrations", "--check", "--dry-run")
        run(BACK, PYTHON, "manage.py", "test")
        run(FRONT, npm, "test")
        run(FRONT, npm, "run", "lint")
        run(FRONT, npm, "run", "build")
        return

    back_up_before_upgrade()
    run(BACK, PYTHON, "manage.py", "migrate", "--noinput")
    processes = []
    try:
        processes.append(subprocess.Popen(
            [PYTHON, "manage.py", "runserver", "127.0.0.1:8000", "--noreload"], cwd=BACK))
        processes.append(subprocess.Popen(
            [node, VITE, "--host", "127.0.0.1", "--port", "5173", "--strictPort"], cwd=FRONT))
        print("Open http://127.0.0.1:5173 after both servers start. Press Ctrl+C to stop.", flush=True)
        while all(child.poll() is None for child in processes):
            time.sleep(0.4)
        sys.exit("A server stopped. Check the messages above and make sure ports 8000 and 5173 are free.")
    except KeyboardInterrupt:
        print("Stopping both servers.")
    finally:
        for child in processes:
            if child.poll() is None:
                child.terminate()
            child.wait()


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        sys.exit(f"Step failed ({exc.returncode}). See the first error above.")
