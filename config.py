"""Configuration loader for Q9 Technologies backend.
All secrets and editable contact settings are loaded from environment variables
or data/site_config.json — never exposed to the public frontend.
"""
import json
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR
FRONTEND_DIR = BASE_DIR
UPLOAD_DIR = Path(os.environ.get("Q9_UPLOAD_DIR", BASE_DIR / "uploads"))
DB_PATH = Path(os.environ.get("Q9_DB_PATH", DATA_DIR / "q9.db"))

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)

SITE_URL = os.environ.get("Q9_SITE_URL", "http://localhost:8000").rstrip("/")
COOKIE_SECURE = os.environ.get("Q9_COOKIE_SECURE", "false").lower() == "true"
SESSION_TTL_HOURS = int(os.environ.get("Q9_SESSION_TTL_HOURS", "12"))

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".txt", ".md",
    ".png", ".jpg", ".jpeg", ".webp",
    ".xls", ".xlsx", ".csv", ".zip",
}

# Signing secret for lightweight form anti-spam tokens
FORM_SECRET = os.environ.get("Q9_FORM_SECRET") or secrets.token_hex(32)

# Admin credentials (must be set via env in production)
ADMIN_USERNAME = os.environ.get("Q9_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD_ENV = os.environ.get("Q9_ADMIN_PASSWORD", "")
ADMIN_PASSWORD_HASH_ENV = os.environ.get("Q9_ADMIN_PASSWORD_HASH", "")

GENERATED_ADMIN_PASSWORD: str | None = None
if not ADMIN_PASSWORD_ENV and not ADMIN_PASSWORD_HASH_ENV:
    GENERATED_ADMIN_PASSWORD = secrets.token_urlsafe(14)


def load_site_config() -> dict:
    """Loads editable public site configuration (contact details, socials)."""
    cfg_path = DATA_DIR / "site_config.json"
    if cfg_path.exists():
        with cfg_path.open("r", encoding="utf-8") as f:
            return json.load(f)
    return {
        "brand_name": "Q9 Technologies",
        "tagline": "Technology. Innovation. Possibilities.",
        "email": "",
        "whatsapp": "",
        "location_ar": "",
        "location_en": "",
        "socials": {
            "linkedin": "",
            "x": "",
            "github": "",
            "instagram": "",
        },
    }
