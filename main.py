"""Q9 Technologies Official Website — FastAPI Backend Server.
Provides secure public endpoints, SQLite persistence, protected admin dashboard APIs,
safe file uploads, anti-spam checks, SEO routes, and static frontend serving.
"""
import json
import secrets
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from pydantic import BaseModel, Field

import config
import database
import security


# PythonAnywhere (WSGI via a2wsgi) never runs ASGI lifespan events
database.init_db()


def public_config() -> dict:
    cfg = config.load_site_config()
    saved = database.get_settings()
    if "contact_email" in saved:
        cfg["contact_email"] = cfg["email"] = saved["contact_email"]
    if "whatsapp" in saved:
        cfg["whatsapp"] = saved["whatsapp"]
    # never show the placeholder address
    for key in ("email", "contact_email"):
        if str(cfg.get(key, "")).endswith(".example"):
            cfg[key] = ""
    return cfg


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    if not security.is_admin_password_configured() and config.GENERATED_ADMIN_PASSWORD:
        print("=" * 64)
        print("[Q9 SECURITY] No Q9_ADMIN_PASSWORD or Q9_ADMIN_PASSWORD_HASH env var set.")
        print(f"[Q9 SECURITY] Temporary admin username: {config.ADMIN_USERNAME}")
        print(f"[Q9 SECURITY] Temporary admin password: {config.GENERATED_ADMIN_PASSWORD}")
        print("[Q9 SECURITY] Run `python3 set_admin_password.py` to save a permanent password in .env!")
        print("=" * 64)
    yield


app = FastAPI(
    title="Q9 Technologies API",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)


@app.get("/style.css")
def asset_css():
    return FileResponse(str(config.BASE_DIR / "style.css"), media_type="text/css")


@app.get("/i18n.js")
def asset_i18n():
    return FileResponse(str(config.BASE_DIR / "i18n.js"), media_type="application/javascript")


@app.get("/app.js")
def asset_app():
    return FileResponse(str(config.BASE_DIR / "app.js"), media_type="application/javascript")


@app.get("/admin.js")
def asset_admin():
    return FileResponse(str(config.BASE_DIR / "admin.js"), media_type="application/javascript")


@app.get("/tajlab-preview.jpg")
def asset_tajlab():
    return FileResponse(str(config.BASE_DIR / "tajlab-preview.jpg"), media_type="image/jpeg")


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    path = request.url.path.rstrip("/") or "/"
    if path.startswith("/api/admin") or path == "/admin":
        response.headers["Cache-Control"] = "no-store, private"
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _is_https_request(request: Request) -> bool:
    proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    if proto:
        return proto == "https"
    return request.url.scheme == "https"


# ---- Admin Auth Dependency ----
SESSION_COOKIE = "q9_admin_session"


def require_admin(request: Request) -> str:
    token = request.cookies.get(SESSION_COOKIE, "")
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")
    username = database.verify_admin_session(security.hash_session_token(token))
    if not username:
        raise HTTPException(status_code=401, detail="Session expired or invalid")
    return username


# ---- Public API Routes ----
@app.get("/api/health")
def health_check():
    return {"status": "ok", "brand": "Q9 Technologies"}


@app.get("/api/config")
def get_public_config():
    return public_config()


@app.get("/api/challenge")
def get_form_challenge():
    return {"token": security.issue_form_token()}


@app.get("/api/projects")
def list_projects():
    return {"projects": database.list_published_projects()}


@app.get("/api/projects/{slug}")
def get_project(slug: str):
    proj = database.get_project_by_slug(slug)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    return proj


@app.post("/api/requests")
async def submit_project_request(
    request: Request,
    client_name: str = Form(...),
    company_name: str = Form(""),
    email: str = Form(...),
    phone: str = Form(...),
    activity_type: str = Form(...),
    system_type: str = Form(...),
    description: str = Form(...),
    platforms: str = Form("[]"),
    budget: str = Form("unspecified"),
    expected_timeline: str = Form(""),
    website_url: str = Form(""),  # honeypot field
    form_token: str = Form(""),
    attachment: Optional[UploadFile] = File(None),
):
    ip = _client_ip(request)
    if not security.rate_limiter.allow(f"req:{ip}", max_hits=6, window_seconds=600):
        raise HTTPException(status_code=429, detail="Too many requests. Please try again later.")

    if website_url.strip():
        raise HTTPException(status_code=400, detail="Request rejected.")

    if not security.verify_form_token(form_token):
        raise HTTPException(status_code=400, detail="Form session expired or submitted too quickly. Please refresh and retry.")

    client_name = client_name.strip()
    company_name = company_name.strip()
    email = email.strip()
    phone = phone.strip()
    activity_type = activity_type.strip()
    system_type = system_type.strip()
    description = description.strip()
    budget = budget.strip() or "unspecified"
    expected_timeline = expected_timeline.strip()

    if len(client_name) < 2 or len(client_name) > 120:
        raise HTTPException(status_code=422, detail="Invalid client name.")
    if not security.is_valid_email(email) or len(email) > 160:
        raise HTTPException(status_code=422, detail="Invalid email address.")
    if len(phone) < 7 or len(phone) > 40:
        raise HTTPException(status_code=422, detail="Invalid phone or WhatsApp number.")
    if len(activity_type) < 2 or len(system_type) < 2:
        raise HTTPException(status_code=422, detail="Activity type and system type are required.")
    if len(description) < 15 or len(description) > 5000:
        raise HTTPException(status_code=422, detail="Project description must be between 15 and 5000 characters.")

    try:
        parsed_platforms = json.loads(platforms)
        if not isinstance(parsed_platforms, list):
            parsed_platforms = []
    except Exception:
        parsed_platforms = [p.strip() for p in platforms.split(",") if p.strip()]
    allowed_platforms = {"web", "android", "ios", "desktop", "multi"}
    clean_platforms = [p for p in parsed_platforms if isinstance(p, str) and p.lower() in allowed_platforms]
    if not clean_platforms:
        raise HTTPException(status_code=422, detail="Please select at least one target platform.")

    attachment_original = ""
    attachment_stored = ""
    attachment_size = 0
    if attachment and attachment.filename:
        ext = security.validate_upload_extension(attachment.filename)
        if not ext:
            raise HTTPException(status_code=422, detail="Unsupported attachment file type.")
        data = await attachment.read()
        if len(data) > config.MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Attachment exceeds 10 MB limit.")
        if len(data) > 0:
            attachment_original = security.sanitize_filename(attachment.filename)
            attachment_stored = f"{uuid.uuid4().hex}{ext}"
            dest = (config.UPLOAD_DIR / attachment_stored).resolve()
            if config.UPLOAD_DIR.resolve() not in dest.parents:
                raise HTTPException(status_code=400, detail="Invalid upload path.")
            dest.write_bytes(data)
            attachment_size = len(data)

    ref_code = security.generate_reference_code("Q9")
    saved = database.create_project_request(
        {
            "reference_code": ref_code,
            "client_name": client_name,
            "company_name": company_name,
            "email": email,
            "phone": phone,
            "activity_type": activity_type,
            "system_type": system_type,
            "description": description,
            "platforms": clean_platforms,
            "budget": budget[:80],
            "expected_timeline": expected_timeline[:120],
            "attachment_original_name": attachment_original,
            "attachment_stored_name": attachment_stored,
            "attachment_size": attachment_size,
        }
    )

    return {
        "success": True,
        "reference_code": saved["reference_code"],
        "created_at": saved["created_at"],
    }


class ContactPayload(BaseModel):
    sender_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., max_length=160)
    phone: str = Field("", max_length=40)
    subject: str = Field("", max_length=160)
    message: str = Field(..., min_length=10, max_length=4000)
    website_url: str = ""  # honeypot
    form_token: str = ""


@app.post("/api/contact")
def submit_contact_message(payload: ContactPayload, request: Request):
    ip = _client_ip(request)
    if not security.rate_limiter.allow(f"msg:{ip}", max_hits=6, window_seconds=600):
        raise HTTPException(status_code=429, detail="Too many messages. Please try again later.")
    if payload.website_url.strip():
        raise HTTPException(status_code=400, detail="Message rejected.")
    if not security.verify_form_token(payload.form_token):
        raise HTTPException(status_code=400, detail="Form session expired or submitted too quickly.")
    if not security.is_valid_email(payload.email):
        raise HTTPException(status_code=422, detail="Invalid email address.")

    ref_code = security.generate_reference_code("MSG")
    saved = database.create_contact_message(
        {
            "reference_code": ref_code,
            "sender_name": payload.sender_name.strip(),
            "email": payload.email.strip(),
            "phone": payload.phone.strip(),
            "subject": payload.subject.strip(),
            "message": payload.message.strip(),
        }
    )
    return {
        "success": True,
        "reference_code": saved["reference_code"],
        "created_at": saved["created_at"],
    }


# ---- Admin Auth & Management APIs ----
class LoginPayload(BaseModel):
    username: str
    password: str


@app.post("/api/admin/login")
def admin_login(payload: LoginPayload, request: Request, response: Response):
    ip = _client_ip(request)
    if not security.rate_limiter.allow(f"login:{ip}", max_hits=10, window_seconds=600):
        raise HTTPException(status_code=429, detail="Too many login attempts. Please wait and try again.")
    if not security.is_admin_password_configured():
        raise HTTPException(
            status_code=503,
            detail="Admin password is not configured in .env yet. Run `python3 set_admin_password.py` on the server and reload.",
        )
    if not security.verify_admin_credentials(payload.username, payload.password):
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    raw_token = secrets.token_urlsafe(32)
    database.create_admin_session(security.hash_session_token(raw_token), payload.username.strip())
    cookie_secure = config.COOKIE_SECURE and _is_https_request(request)
    response.set_cookie(
        key=SESSION_COOKIE,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=cookie_secure,
        max_age=config.SESSION_TTL_HOURS * 3600,
        path="/",
    )
    return {"authenticated": True, "username": payload.username.strip()}


@app.post("/api/admin/logout")
def admin_logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE, "")
    if token:
        database.delete_admin_session(security.hash_session_token(token))
    response.delete_cookie(key=SESSION_COOKIE, path="/")
    return {"authenticated": False}


@app.get("/api/admin/me")
def admin_me(username: str = Depends(require_admin)):
    return {"authenticated": True, "username": username}


@app.get("/api/admin/stats")
def admin_stats(_: str = Depends(require_admin)):
    return database.get_request_stats()


@app.get("/api/admin/requests")
def admin_list_requests(
    status: Optional[str] = None,
    q: Optional[str] = None,
    _: str = Depends(require_admin),
):
    return {"requests": database.list_project_requests(status=status, query=q)}


@app.get("/api/admin/requests/{req_id}")
def admin_get_request(req_id: int, _: str = Depends(require_admin)):
    item = database.get_project_request_by_id(req_id)
    if not item:
        raise HTTPException(status_code=404, detail="Request not found")
    item["has_attachment"] = bool(item.pop("attachment_stored_name", ""))
    return item


class RequestUpdatePayload(BaseModel):
    status: Optional[str] = None
    internal_notes: Optional[str] = Field(None, max_length=5000)


@app.patch("/api/admin/requests/{req_id}")
def admin_update_request(
    req_id: int,
    payload: RequestUpdatePayload,
    _: str = Depends(require_admin),
):
    try:
        updated = database.update_project_request(
            req_id=req_id,
            status=payload.status,
            internal_notes=payload.internal_notes,
        )
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid status value.")
    if not updated:
        raise HTTPException(status_code=404, detail="Request not found")
    return updated


@app.get("/api/admin/requests/{req_id}/attachment")
def admin_download_attachment(req_id: int, _: str = Depends(require_admin)):
    item = database.get_project_request_by_id(req_id)
    if not item or not item.get("attachment_stored_name"):
        raise HTTPException(status_code=404, detail="Attachment not found")
    file_path = (config.UPLOAD_DIR / item["attachment_stored_name"]).resolve()
    if config.UPLOAD_DIR.resolve() not in file_path.parents or not file_path.exists():
        raise HTTPException(status_code=404, detail="Attachment file missing")
    return FileResponse(
        path=str(file_path),
        filename=item.get("attachment_original_name") or file_path.name,
        media_type="application/octet-stream",
    )


@app.get("/api/admin/messages")
def admin_list_messages(_: str = Depends(require_admin)):
    return {"messages": database.list_contact_messages()}


class SettingsPayload(BaseModel):
    contact_email: str = Field(..., max_length=160)
    whatsapp: str = Field("", max_length=40)


@app.get("/api/admin/settings")
def admin_get_settings(_: str = Depends(require_admin)):
    cfg = public_config()
    return {"contact_email": cfg.get("contact_email", ""), "whatsapp": cfg.get("whatsapp", "")}


@app.put("/api/admin/settings")
def admin_save_settings(payload: SettingsPayload, _: str = Depends(require_admin)):
    email = payload.contact_email.strip()
    if not security.is_valid_email(email):
        raise HTTPException(status_code=422, detail="بريد إلكتروني غير صحيح.")
    database.set_setting("contact_email", email)
    database.set_setting("whatsapp", payload.whatsapp.strip())
    return {"success": True}


IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}
FILE_EXT = {".apk", ".zip", ".pdf", ".exe", ".msi"}


def _store_media(upload: Optional[UploadFile], allowed: set) -> str:
    if not upload or not upload.filename:
        return ""
    ext = Path(upload.filename).suffix.lower()
    if ext not in allowed:
        raise HTTPException(status_code=422, detail=f"نوع الملف غير مسموح: {ext}")
    name = f"{uuid.uuid4().hex}{ext}"
    dest = config.MEDIA_DIR / name
    size = 0
    with dest.open("wb") as out:
        while chunk := upload.file.read(1024 * 1024):
            size += len(chunk)
            if size > config.MAX_MEDIA_BYTES:
                out.close()
                dest.unlink()
                raise HTTPException(status_code=413, detail="حجم الملف أكبر من 90MB.")
            out.write(chunk)
    return f"/media/{name}"


def _remove_media(url: str) -> None:
    if url.startswith("/media/"):
        (config.MEDIA_DIR / Path(url).name).unlink(missing_ok=True)


@app.get("/media/{name}")
def serve_media(name: str):
    path = config.MEDIA_DIR / Path(name).name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    kind = "application/vnd.android.package-archive" if path.suffix == ".apk" else None
    return FileResponse(str(path), media_type=kind, filename=None if path.suffix.lower() in IMAGE_EXT else path.name)


@app.get("/api/admin/projects")
def admin_list_projects(_: str = Depends(require_admin)):
    return {"projects": database.list_all_projects()}


@app.post("/api/admin/projects")
def admin_save_project(
    slug: str = Form(""),
    title: str = Form(..., min_length=2, max_length=120),
    summary: str = Form(..., min_length=5, max_length=600),
    description: str = Form("", max_length=5000),
    features: str = Form("", max_length=5000),
    link: str = Form("", max_length=500),
    published: bool = Form(False),
    image: Optional[UploadFile] = File(None),
    download: Optional[UploadFile] = File(None),
    _: str = Depends(require_admin),
):
    link = link.strip()
    if link and not link.startswith(("https://", "http://")):
        raise HTTPException(status_code=422, detail="الرابط يجب أن يبدأ بـ https://")
    old = next((p for p in database.list_all_projects() if p["slug"] == slug), None)
    data = dict(old or {})
    data.pop("published", None)
    data["slug"] = old["slug"] if old else f"p-{uuid.uuid4().hex[:8]}"
    lines = [x.strip() for x in features.splitlines() if x.strip()]
    data.update(
        title_ar=title.strip(),
        summary_ar=summary.strip(),
        description_ar=description.strip(),
        features=lines,
        link=link,
    )
    if old and (
        old.get("summary_ar") != data["summary_ar"]
        or old.get("description_ar") != data["description_ar"]
        or old.get("features") != lines
    ):
        for key in ("summary_en", "description_en", "features_en"):
            data.pop(key, None)
    for field, upload, allowed in (("image", image, IMAGE_EXT), ("file_url", download, FILE_EXT)):
        url = _store_media(upload, allowed)
        if url:
            _remove_media(data.get(field, ""))
            data[field] = url
    database.save_project(data["slug"], data, published)
    return {"success": True, "slug": data["slug"]}


@app.delete("/api/admin/projects/{slug}")
def admin_delete_project(slug: str, _: str = Depends(require_admin)):
    old = next((p for p in database.list_all_projects() if p["slug"] == slug), None)
    if old:
        _remove_media(old.get("image", ""))
        _remove_media(old.get("file_url", ""))
        database.delete_project(slug)
    return {"success": True}


# ---- SEO Routes ----
@app.get("/robots.txt", response_class=PlainTextResponse)
def robots_txt():
    return (
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /admin\n"
        "Disallow: /api/\n"
        f"Sitemap: {config.SITE_URL}/sitemap.xml\n"
    )


@app.get("/sitemap.xml")
def sitemap_xml():
    static_paths = ["", "/services", "/portfolio", "/request", "/about", "/contact"]
    projects = database.list_published_projects()
    urls = [f"{config.SITE_URL}{p}" for p in static_paths]
    urls.extend(f"{config.SITE_URL}/portfolio/{proj['slug']}" for proj in projects)
    body = "".join(f"<url><loc>{u}</loc></url>" for u in urls)
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        f"{body}</urlset>"
    )
    return Response(content=xml, media_type="application/xml")


# ---- Frontend Page Routes (support both /admin and /admin/) ----
@app.get("/admin", response_class=HTMLResponse)
@app.get("/admin/", response_class=HTMLResponse)
def serve_admin():
    admin_file = config.FRONTEND_DIR / "admin.html"
    if not admin_file.exists():
        raise HTTPException(status_code=404, detail="Admin UI not found")
    return FileResponse(str(admin_file), media_type="text/html")


@app.get("/{full_path:path}", response_class=HTMLResponse)
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API route not found")
    index_file = config.FRONTEND_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="Frontend not found")
    return FileResponse(str(index_file), media_type="text/html")
