"""Security utilities: PBKDF2 password hashing, HMAC form tokens,
sliding-window rate limiting, and safe file validation.
Uses Python standard library only — zero external crypto dependencies.
"""
import hashlib
import hmac
import os
import re
import secrets
import time
from collections import defaultdict, deque
from pathlib import Path

import config

# ---- Password Hashing (PBKDF2-SHA256) ----
PBKDF2_ITERATIONS = 260_000


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        cleaned = stored_hash.strip().strip('"').strip("'")
        algo, iter_s, salt, digest_hex = cleaned.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        iterations = int(iter_s)
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        )
        return hmac.compare_digest(dk.hex(), digest_hex.strip().lower())
    except Exception:
        return False


def _current_admin_username() -> str:
    return (os.getenv("Q9_ADMIN_USERNAME") or config.ADMIN_USERNAME or "admin").strip()


def _current_admin_hash() -> str:
    """Resolve active admin password hash dynamically so .env updates loaded
    before or after import always take effect cleanly.
    """
    env_hash = (os.getenv("Q9_ADMIN_PASSWORD_HASH") or config.ADMIN_PASSWORD_HASH_ENV or "").strip()
    if env_hash:
        return env_hash.strip('"').strip("'")

    env_pass = os.getenv("Q9_ADMIN_PASSWORD") or config.ADMIN_PASSWORD_ENV or ""
    if env_pass:
        return hash_password(env_pass)

    # Fallback generated password (when neither env var is configured)
    return _FALLBACK_ADMIN_HASH


def get_active_admin_hash() -> str:
    return _current_admin_hash()


_FALLBACK_ADMIN_HASH = hash_password(config.GENERATED_ADMIN_PASSWORD or "")


def verify_admin_credentials(username: str, password: str) -> bool:
    if not username or not password:
        return False
    expected_user = _current_admin_username()
    user_ok = hmac.compare_digest(username.strip(), expected_user)
    pass_ok = verify_password(password, _current_admin_hash())
    return user_ok and pass_ok


def is_admin_password_configured() -> bool:
    env_hash = (os.getenv("Q9_ADMIN_PASSWORD_HASH") or config.ADMIN_PASSWORD_HASH_ENV or "").strip()
    env_pass = (os.getenv("Q9_ADMIN_PASSWORD") or config.ADMIN_PASSWORD_ENV or "").strip()
    return bool(env_hash or env_pass)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# ---- Anti-spam signed form timestamp token ----
def issue_form_token() -> str:
    ts = str(int(time.time()))
    sig = hmac.new(
        config.FORM_SECRET.encode("utf-8"),
        ts.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:24]
    return f"{ts}.{sig}"


def verify_form_token(token: str, min_age_seconds: int = 2, max_age_seconds: int = 7200) -> bool:
    if not token or "." not in token:
        return False
    try:
        ts_s, sig = token.split(".", 1)
        expected = hmac.new(
            config.FORM_SECRET.encode("utf-8"),
            ts_s.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()[:24]
        if not hmac.compare_digest(sig, expected):
            return False
        age = time.time() - int(ts_s)
        return min_age_seconds <= age <= max_age_seconds
    except Exception:
        return False


# ---- In-memory sliding window rate limiter ----
class RateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, max_hits: int, window_seconds: int) -> bool:
        now = time.monotonic()
        dq = self._buckets[key]
        cutoff = now - window_seconds
        while dq and dq[0] < cutoff:
            dq.popleft()
        if len(dq) >= max_hits:
            return False
        dq.append(now)
        return True

    def reset(self) -> None:
        self._buckets.clear()


rate_limiter = RateLimiter()


# ---- Sanitization & Upload Validation ----
def sanitize_filename(name: str) -> str:
    base = Path(name).name
    cleaned = re.sub(r"[^\w.\- ]+", "_", base, flags=re.UNICODE).strip(" .")
    return (cleaned[:120] or "attachment")


def validate_upload_extension(filename: str) -> str | None:
    ext = Path(filename).suffix.lower()
    if ext not in config.ALLOWED_EXTENSIONS:
        return None
    return ext


def is_valid_email(email: str) -> bool:
    return bool(re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email.strip()))


def generate_reference_code(prefix: str = "Q9") -> str:
    # Example: Q9-2026-A7F3C2
    year = time.strftime("%Y")
    rand = secrets.token_hex(3).upper()
    return f"{prefix}-{year}-{rand}"
