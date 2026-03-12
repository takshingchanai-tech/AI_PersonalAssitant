"""
Calendar events CRUD service.
"""

import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional
from database.db import get_db

logger = logging.getLogger(__name__)


def _parse_event(row) -> dict:
    d = dict(row)
    d["all_day"] = bool(d.get("all_day", 1))
    return d


def get_all_events(upcoming_days: Optional[int] = None) -> list[dict]:
    db = get_db()
    if upcoming_days is not None:
        now = datetime.now(timezone.utc).date().isoformat()
        future = (datetime.now(timezone.utc).date() + timedelta(days=upcoming_days)).isoformat()
        rows = db.execute("""
            SELECT * FROM calendar_events
            WHERE start_date >= ? AND start_date <= ?
            ORDER BY start_date ASC
            LIMIT 50
        """, (now, future)).fetchall()
    else:
        rows = db.execute(
            "SELECT * FROM calendar_events ORDER BY start_date ASC"
        ).fetchall()
    return [_parse_event(r) for r in rows]


def get_upcoming_events(days: int = 14) -> list[dict]:
    return get_all_events(upcoming_days=days)


def get_event_by_id(event_id: str) -> Optional[dict]:
    db = get_db()
    row = db.execute("SELECT * FROM calendar_events WHERE id = ?", (event_id,)).fetchone()
    return _parse_event(row) if row else None


def create_event(data: dict) -> dict:
    db = get_db()
    event_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        INSERT INTO calendar_events (id, title, description, start_date, end_date, all_day, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        event_id,
        data["title"],
        data.get("description") or "",
        data["start_date"],
        data.get("end_date"),
        1 if data.get("all_day", True) else 0,
        now, now,
    ))
    db.commit()
    return get_event_by_id(event_id)


def update_event(event_id: str, data: dict) -> Optional[dict]:
    existing = get_event_by_id(event_id)
    if not existing:
        return None
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""
        UPDATE calendar_events SET title=?, description=?, start_date=?, end_date=?, all_day=?, updated_at=?
        WHERE id=?
    """, (
        data.get("title", existing["title"]),
        data.get("description", existing["description"]),
        data.get("start_date", existing["start_date"]),
        data.get("end_date", existing["end_date"]),
        1 if data.get("all_day", existing["all_day"]) else 0,
        now,
        event_id,
    ))
    db.commit()
    return get_event_by_id(event_id)


def delete_event(event_id: str) -> bool:
    db = get_db()
    cur = db.execute("DELETE FROM calendar_events WHERE id = ?", (event_id,))
    db.commit()
    return cur.rowcount > 0
