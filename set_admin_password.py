"""Interactive helper to set or reset the Q9 Technologies admin password in `.env`.
Usage on PythonAnywhere Bash console:
    python3 set_admin_password.py
"""
import getpass
import secrets
from pathlib import Path

import security

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"


def update_env(updates: dict[str, str]) -> None:
    lines = ENV_PATH.read_text(encoding="utf-8-sig").splitlines() if ENV_PATH.is_file() else []
    seen = set()
    new_lines = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            new_lines.append(line)
            continue
        key = stripped.split("=", 1)[0].strip()
        if key in updates:
            new_lines.append(f"{key}={updates[key]}")
            seen.add(key)
        else:
            new_lines.append(line)
    for key, val in updates.items():
        if key not in seen:
            new_lines.append(f"{key}={val}")
    ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


def main() -> None:
    print("=== Q9 Technologies Admin Password Setup ===")
    username = input("Admin username [admin]: ").strip() or "admin"
    password = getpass.getpass("New admin password (min 8 chars): ")
    if len(password) < 8:
        print("Error: Password must be at least 8 characters.")
        raise SystemExit(1)
    confirm = getpass.getpass("Confirm new password: ")
    if password != confirm:
        print("Error: Passwords do not match.")
        raise SystemExit(1)

    pw_hash = security.hash_password(password)
    updates = {
        "Q9_ADMIN_USERNAME": username,
        "Q9_ADMIN_PASSWORD_HASH": pw_hash,
        "Q9_ADMIN_PASSWORD": "",
        "Q9_COOKIE_SECURE": "true",
        "Q9_SITE_URL": "https://q9.pythonanywhere.com",
    }
    if not ENV_PATH.is_file() or "Q9_FORM_SECRET=" not in ENV_PATH.read_text(encoding="utf-8-sig"):
        updates["Q9_FORM_SECRET"] = secrets.token_urlsafe(32)

    update_env(updates)
    print(f"\nSaved! Username: {username}")
    print(f"Updated file: {ENV_PATH}")
    print("Now go to PythonAnywhere -> Web tab -> click Reload.")


if __name__ == "__main__":
    main()
