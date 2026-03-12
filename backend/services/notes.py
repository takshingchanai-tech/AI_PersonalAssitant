"""
Notes CRUD service with FTS5 search.
"""

import json
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional
from database.db import get_db

logger = logging.getLogger(__name__)


def _parse_note(row) -> dict:
    d = dict(row)
    d["tags"] = json.loads(d.get("tags", "[]"))
    d["pinned"] = bool(d.get("pinned", 0))
    d["ai_created"] = bool(d.get("ai_created", 0))
    return d


def get_all_notes(query: Optional[str] = None) -> list[dict]:
    db = get_db()
    if query and query.strip():
        sanitized = " ".join(
            w for w in query.replace("'", " ").split() if w.isalnum()
        )
        if sanitized:
            try:
                rows = db.execute("""
                    SELECT n.* FROM notes n
                    JOIN notes_fts ON notes_fts.rowid = n.rowid
                    WHERE notes_fts MATCH ?
                    ORDER BY n.pinned DESC, n.updated_at DESC
                """, (sanitized + "*",)).fetchall()
                return [_parse_note(r) for r in rows]
            except Exception as e:
                logger.warning(f"FTS search failed, falling back: {e}")

    rows = db.execute(
        "SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC"
    ).fetchall()
    return [_parse_note(r) for r in rows]


def get_note_by_id(note_id: str) -> Optional[dict]:
    db = get_db()
    row = db.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
    return _parse_note(row) if row else None


def create_note(data: dict) -> dict:
    db = get_db()
    note_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        INSERT INTO notes (id, title, content, tags, ai_created, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        note_id,
        data.get("title", "Untitled"),
        data.get("content", ""),
        json.dumps(data.get("tags", [])),
        1 if data.get("ai_created") else 0,
        now, now,
    ))
    db.commit()
    return get_note_by_id(note_id)


def update_note(note_id: str, data: dict) -> Optional[dict]:
    existing = get_note_by_id(note_id)
    if not existing:
        return None
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        UPDATE notes SET title=?, content=?, tags=?, pinned=?, updated_at=? WHERE id=?
    """, (
        data.get("title", existing["title"]),
        data.get("content", existing["content"]),
        json.dumps(data.get("tags", existing["tags"])),
        1 if data.get("pinned", existing["pinned"]) else 0,
        now,
        note_id,
    ))
    db.commit()
    return get_note_by_id(note_id)


def delete_note(note_id: str) -> bool:
    db = get_db()
    cur = db.execute("DELETE FROM notes WHERE id = ?", (note_id,))
    db.commit()
    return cur.rowcount > 0
