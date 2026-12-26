"""Configuration loader for Q9 Technologies.
Reads environment variables and automatically loads a local `.env` file
using Python's standard library only (no python-dotenv dependency required).
"""
import json
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR
FRONTEND_DIR = BASE_DIR

DB_PATH = Path(os.getenv("Q9_DB_PATH", str(BASE_DIR / "q9.db")))
UPLOAD_DIR = Path(os.getenv("Q9_UPLOAD_DIR", str(BASE_DIR / "uploads")))
MEDIA_DIR = Path(os.getenv("Q9_MEDIA_DIR", str(BASE_DIR / "media")))


def _strip_quotes(val: str) -> str:
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        return val[1:-1]
    return val


def load_dotenv_file(env_path: Path | None = None) -> None:
    """Load key=value pairs from .env into os.environ (without overwriting existing env vars)."""
    path = env_path or (BASE_DIR / ".env")
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        if key.startswith("export "):
            key = key[7:].strip()
        if not key:
            continue
        os.environ.setdefault(key, _strip_quotes(val))


# Load .env immediately on import
load_dotenv_file()

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)

SITE_URL = os.getenv("Q9_SITE_URL", "https://q9.pythonanywhere.com").rstrip("/")

ADMIN_USERNAME = _strip_quotes(os.getenv("Q9_ADMIN_USERNAME", "admin")) or "admin"
ADMIN_PASSWORD_ENV = _strip_quotes(os.getenv("Q9_ADMIN_PASSWORD", ""))
ADMIN_PASSWORD_HASH_ENV = _strip_quotes(os.getenv("Q9_ADMIN_PASSWORD_HASH", ""))

GENERATED_ADMIN_PASSWORD: str | None = None
if not ADMIN_PASSWORD_ENV and not ADMIN_PASSWORD_HASH_ENV:
    GENERATED_ADMIN_PASSWORD = secrets.token_urlsafe(16)

FORM_SECRET = _strip_quotes(os.getenv("Q9_FORM_SECRET", "")) or secrets.token_urlsafe(32)
SESSION_TTL_HOURS = int(os.getenv("Q9_SESSION_TTL_HOURS", "24") or "24")

_cookie_secure_raw = os.getenv("Q9_COOKIE_SECURE", "true").strip().lower()
COOKIE_SECURE = _cookie_secure_raw not in ("0", "false", "no", "off")

MAX_UPLOAD_BYTES = 10 * 1024 * 1024   # 10 MB
MAX_MEDIA_BYTES = 90 * 1024 * 1024    # 90 MB

ALLOWED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".txt", ".md",
    ".png", ".jpg", ".jpeg", ".webp",
    ".xls", ".xlsx", ".csv", ".zip",
}


def load_site_config() -> dict:
    cfg_path = BASE_DIR / "site_config.json"
    if not cfg_path.is_file():
        return {"brand_name": "Q9 Technologies", "tagline": "Technology. Innovation. Possibilities."}
    return json.loads(cfg_path.read_text(encoding="utf-8"))
