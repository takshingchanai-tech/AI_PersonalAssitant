"""
Tasks CRUD service.
"""

import uuid
import logging
from datetime import datetime, timezone
from typing import Optional
from database.db import get_db

logger = logging.getLogger(__name__)


def _parse_task(row) -> dict:
    d = dict(row)
    d["completed"] = bool(d.get("completed", 0))
    return d


def get_all_tasks() -> list[dict]:
    db = get_db()
    rows = db.execute(
        "SELECT * FROM tasks ORDER BY completed ASC, created_at DESC"
    ).fetchall()
    return [_parse_task(r) for r in rows]


def get_task_by_id(task_id: str) -> Optional[dict]:
    db = get_db()
    row = db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    return _parse_task(row) if row else None


def create_task(data: dict) -> dict:
    db = get_db()
    task_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        INSERT INTO tasks (id, content, completed, created_at, updated_at)
        VALUES (?, ?, 0, ?, ?)
    """, (task_id, data.get("content", ""), now, now))
    db.commit()
    return get_task_by_id(task_id)


def update_task(task_id: str, data: dict) -> Optional[dict]:
    existing = get_task_by_id(task_id)
    if not existing:
        return None
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        UPDATE tasks SET content=?, completed=?, updated_at=? WHERE id=?
    """, (
        data.get("content", existing["content"]),
        1 if data.get("completed", existing["completed"]) else 0,
        now,
        task_id,
    ))
    db.commit()
    return get_task_by_id(task_id)


def delete_task(task_id: str) -> bool:
    db = get_db()
    cur = db.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
    db.commit()
    return cur.rowcount > 0
