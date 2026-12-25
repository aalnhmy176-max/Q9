"""SQLite database layer for Q9 Technologies.
Handles schema initialization, WAL mode, parameterized CRUD queries,
admin sessions, project requests, contact messages, and portfolio projects.
"""
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import config

VALID_STATUSES = [
    "new",
    "in_review",
    "contacted",
    "in_progress",
    "completed",
    "rejected",
]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(config.DB_PATH), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS project_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reference_code TEXT UNIQUE NOT NULL,
                client_name TEXT NOT NULL,
                company_name TEXT DEFAULT '',
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                activity_type TEXT NOT NULL,
                system_type TEXT NOT NULL,
                description TEXT NOT NULL,
                platforms_json TEXT NOT NULL,
                budget TEXT DEFAULT 'unspecified',
                expected_timeline TEXT DEFAULT '',
                attachment_original_name TEXT DEFAULT '',
                attachment_stored_name TEXT DEFAULT '',
                attachment_size INTEGER DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'new',
                internal_notes TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_requests_status ON project_requests(status);
            CREATE INDEX IF NOT EXISTS idx_requests_created ON project_requests(created_at DESC);

            CREATE TABLE IF NOT EXISTS contact_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reference_code TEXT UNIQUE NOT NULL,
                sender_name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT DEFAULT '',
                subject TEXT DEFAULT '',
                message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'new',
                internal_notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS admin_sessions (
                token_hash TEXT PRIMARY KEY,
                username TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                sort_order INTEGER DEFAULT 0,
                is_published INTEGER DEFAULT 1,
                data_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        conn.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        # Seed once, so projects deleted from the admin panel stay deleted
        if not conn.execute("SELECT 1 FROM settings WHERE key = 'seeded_v2'").fetchone():
            items = json.loads((config.DATA_DIR / "seed_projects.json").read_text(encoding="utf-8"))
            for idx, item in enumerate(items):
                conn.execute(
                    "INSERT INTO projects (slug, sort_order, is_published, data_json, created_at) VALUES (?, ?, 1, ?, ?) "
                    "ON CONFLICT(slug) DO UPDATE SET data_json = excluded.data_json",
                    (item["slug"], idx, json.dumps(item, ensure_ascii=False), _utc_now()),
                )
            conn.execute("INSERT OR IGNORE INTO settings VALUES ('seeded_v2', '1')")


# ---- Settings & project management ----
def get_settings() -> dict[str, str]:
    with get_conn() as conn:
        return {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings")}


def set_setting(key: str, value: str) -> None:
    with get_conn() as conn:
        conn.execute("INSERT OR REPLACE INTO settings VALUES (?, ?)", (key, value))


def list_all_projects() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY sort_order, id").fetchall()
    return [{**json.loads(r["data_json"]), "slug": r["slug"], "published": bool(r["is_published"])} for r in rows]


def save_project(slug: str, data: dict[str, Any], published: bool) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO projects (slug, sort_order, is_published, data_json, created_at) VALUES (?, 100, ?, ?, ?) "
            "ON CONFLICT(slug) DO UPDATE SET is_published = excluded.is_published, data_json = excluded.data_json",
            (slug, int(published), json.dumps(data, ensure_ascii=False), _utc_now()),
        )


def delete_project(slug: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM projects WHERE slug = ?", (slug,))


# ---- Public Portfolio Queries ----
def list_published_projects() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT data_json FROM projects WHERE is_published = 1 ORDER BY sort_order ASC, id ASC"
        ).fetchall()
    return [json.loads(r["data_json"]) for r in rows]


def get_project_by_slug(slug: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT data_json FROM projects WHERE slug = ? AND is_published = 1",
            (slug,),
        ).fetchone()
    return json.loads(row["data_json"]) if row else None


# ---- Project Requests CRUD ----
def create_project_request(payload: dict[str, Any]) -> dict[str, Any]:
    now = _utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO project_requests (
                reference_code, client_name, company_name, email, phone,
                activity_type, system_type, description, platforms_json,
                budget, expected_timeline,
                attachment_original_name, attachment_stored_name, attachment_size,
                status, internal_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?)
            """,
            (
                payload["reference_code"],
                payload["client_name"],
                payload.get("company_name", ""),
                payload["email"],
                payload["phone"],
                payload["activity_type"],
                payload["system_type"],
                payload["description"],
                json.dumps(payload["platforms"], ensure_ascii=False),
                payload.get("budget", "unspecified"),
                payload.get("expected_timeline", ""),
                payload.get("attachment_original_name", ""),
                payload.get("attachment_stored_name", ""),
                int(payload.get("attachment_size", 0)),
                now,
                now,
            ),
        )
        req_id = cur.lastrowid
    return {
        "id": req_id,
        "reference_code": payload["reference_code"],
        "created_at": now,
    }


def list_project_requests(
    status: str | None = None,
    query: str | None = None,
) -> list[dict[str, Any]]:
    sql = "SELECT * FROM project_requests WHERE 1=1"
    params: list[Any] = []
    if status and status in VALID_STATUSES:
        sql += " AND status = ?"
        params.append(status)
    if query and query.strip():
        like = f"%{query.strip()}%"
        sql += (
            " AND (reference_code LIKE ? OR client_name LIKE ? OR company_name LIKE ? "
            "OR email LIKE ? OR phone LIKE ? OR system_type LIKE ? OR activity_type LIKE ?)"
        )
        params.extend([like] * 7)
    sql += " ORDER BY created_at DESC, id DESC"
    with get_conn() as conn:
        rows = conn.execute(sql, params).fetchall()
    result = []
    for r in rows:
        d = dict(r)
        d["platforms"] = json.loads(d.pop("platforms_json", "[]"))
        # Never leak server path; expose boolean flag + original name
        d["has_attachment"] = bool(d.pop("attachment_stored_name", ""))
        result.append(d)
    return result


def get_project_request_by_id(req_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM project_requests WHERE id = ?",
            (req_id,),
        ).fetchone()
    if not row:
        return None
    d = dict(row)
    d["platforms"] = json.loads(d.pop("platforms_json", "[]"))
    return d


def update_project_request(
    req_id: int,
    status: str | None = None,
    internal_notes: str | None = None,
) -> dict[str, Any] | None:
    updates = []
    params: list[Any] = []
    if status is not None:
        if status not in VALID_STATUSES:
            raise ValueError("Invalid status")
        updates.append("status = ?")
        params.append(status)
    if internal_notes is not None:
        updates.append("internal_notes = ?")
        params.append(internal_notes)
    if not updates:
        return get_project_request_by_id(req_id)

    updates.append("updated_at = ?")
    params.append(_utc_now())
    params.append(req_id)

    with get_conn() as conn:
        cur = conn.execute(
            f"UPDATE project_requests SET {', '.join(updates)} WHERE id = ?",
            params,
        )
        if cur.rowcount == 0:
            return None
    item = get_project_request_by_id(req_id)
    if item:
        item["has_attachment"] = bool(item.pop("attachment_stored_name", ""))
    return item


def get_request_stats() -> dict[str, int]:
    stats = {s: 0 for s in VALID_STATUSES}
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT status, COUNT(*) as cnt FROM project_requests GROUP BY status"
        ).fetchall()
        msg_cnt = conn.execute("SELECT COUNT(*) FROM contact_messages").fetchone()[0]
    total = 0
    for r in rows:
        stats[r["status"]] = r["cnt"]
        total += r["cnt"]
    stats["total"] = total
    stats["contact_messages"] = msg_cnt
    return stats


# ---- Contact Messages CRUD ----
def create_contact_message(payload: dict[str, Any]) -> dict[str, Any]:
    now = _utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO contact_messages (
                reference_code, sender_name, email, phone, subject, message, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'new', ?)
            """,
            (
                payload["reference_code"],
                payload["sender_name"],
                payload["email"],
                payload.get("phone", ""),
                payload.get("subject", ""),
                payload["message"],
                now,
            ),
        )
        msg_id = cur.lastrowid
    return {
        "id": msg_id,
        "reference_code": payload["reference_code"],
        "created_at": now,
    }


def list_contact_messages() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


# ---- Admin Sessions ----
def create_admin_session(token_hash: str, username: str) -> None:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=config.SESSION_TTL_HOURS)
    with get_conn() as conn:
        conn.execute(
            "DELETE FROM admin_sessions WHERE expires_at < ?",
            (now.isoformat(timespec="seconds"),),
        )
        conn.execute(
            """
            INSERT INTO admin_sessions (token_hash, username, created_at, expires_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                token_hash,
                username,
                now.isoformat(timespec="seconds"),
                expires.isoformat(timespec="seconds"),
            ),
        )


def verify_admin_session(token_hash: str) -> str | None:
    now = _utc_now()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT username, expires_at FROM admin_sessions WHERE token_hash = ?",
            (token_hash,),
        ).fetchone()
    if not row:
        return None
    if row["expires_at"] < now:
        delete_admin_session(token_hash)
        return None
    return row["username"]


def delete_admin_session(token_hash: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM admin_sessions WHERE token_hash = ?", (token_hash,))
