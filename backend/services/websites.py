"""
Websites/bookmarks CRUD service.
"""

import json
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional
from database.db import get_db

logger = logging.getLogger(__name__)


def _parse_website(row) -> dict:
    d = dict(row)
    d["tags"] = json.loads(d.get("tags", "[]"))
    d["ai_created"] = bool(d.get("ai_created", 0))
    return d


def get_all_websites() -> list[dict]:
    db = get_db()
    rows = db.execute(
        "SELECT * FROM websites ORDER BY created_at DESC"
    ).fetchall()
    return [_parse_website(r) for r in rows]


def get_website_by_id(website_id: str) -> Optional[dict]:
    db = get_db()
    row = db.execute("SELECT * FROM websites WHERE id = ?", (website_id,)).fetchone()
    return _parse_website(row) if row else None


def create_website(data: dict) -> dict:
    db = get_db()
    website_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        INSERT INTO websites (id, title, url, description, tags, ai_created, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        website_id,
        data["title"],
        data["url"],
        data.get("description") or "",
        json.dumps(data.get("tags", [])),
        1 if data.get("ai_created") else 0,
        now, now,
    ))
    db.commit()
    return get_website_by_id(website_id)


def update_website(website_id: str, data: dict) -> Optional[dict]:
    existing = get_website_by_id(website_id)
    if not existing:
        return None
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        UPDATE websites SET title=?, url=?, description=?, tags=?, updated_at=? WHERE id=?
    """, (
        data.get("title", existing["title"]),
        data.get("url", existing["url"]),
        data.get("description", existing["description"]),
        json.dumps(data.get("tags", existing["tags"])),
        now,
        website_id,
    ))
    db.commit()
    return get_website_by_id(website_id)


def delete_website(website_id: str) -> bool:
    db = get_db()
    cur = db.execute("DELETE FROM websites WHERE id = ?", (website_id,))
    db.commit()
    return cur.rowcount > 0
