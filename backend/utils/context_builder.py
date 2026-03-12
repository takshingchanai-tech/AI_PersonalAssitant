"""
Context builder: merges memory context + productivity data into system prompt sections.
Called by agent.py before each LLM call.
"""

import logging
from services.calendar import get_upcoming_events
from services.notes import get_all_notes
from services.tasks import get_all_tasks
from services.websites import get_all_websites

logger = logging.getLogger(__name__)


def build_calendar_context(days: int = 14) -> str:
    """Return formatted upcoming calendar events string."""
    try:
        events = get_upcoming_events(days)
    except Exception as e:
        logger.warning(f"Calendar context build failed: {e}")
        return ""

    if not events:
        return ""

    lines = [f"Upcoming events (next {days} days):"]
    for ev in events:
        line = f"- {ev['start_date']}: {ev['title']}"
        if ev.get("description"):
            line += f" — {ev['description']}"
        lines.append(line)
    return "\n".join(lines)


def build_notes_context(limit: int = 5) -> str:
    """Return most recent/pinned notes (no FTS filtering — always inject top N)."""
    try:
        notes = get_all_notes()[:limit]
    except Exception as e:
        logger.warning(f"Notes context build failed: {e}")
        return ""

    if not notes:
        return ""

    lines = []
    for note in notes:
        excerpt = note["content"][:300].strip()
        lines.append(f"### {note['title']}\n{excerpt}")
    return "\n\n".join(lines)


def build_tasks_context() -> str:
    """Return all tasks (pending first, then completed)."""
    try:
        tasks = get_all_tasks()
    except Exception as e:
        logger.warning(f"Tasks context build failed: {e}")
        return ""

    if not tasks:
        return ""

    lines = []
    for t in tasks:
        status = "✓" if t["completed"] else "○"
        lines.append(f"{status} {t['content']}")
    return "\n".join(lines)


def build_websites_context() -> str:
    """Return all saved bookmarks."""
    try:
        websites = get_all_websites()
    except Exception as e:
        logger.warning(f"Websites context build failed: {e}")
        return ""

    if not websites:
        return ""

    lines = []
    for w in websites:
        line = f"- [{w['title']}]({w['url']})"
        if w.get("description"):
            line += f" — {w['description']}"
        lines.append(line)
    return "\n".join(lines)
