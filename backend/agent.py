"""
Agent: SSE streaming GPT-4o calls with combined memory + productivity context.
Auto-extracts events/notes/websites after each turn.
"""

import asyncio
import json
import logging
import re
from datetime import datetime, timezone
from typing import AsyncGenerator
from openai import AsyncOpenAI
from memory.manager import MemoryManager
from utils.context_builder import build_calendar_context, build_notes_context, build_tasks_context, build_websites_context

logger = logging.getLogger(__name__)

MODEL = "qwen-max"
EXTRACTION_MODEL = "qwen-turbo"


class StreamingAgent:
    def __init__(self, client: AsyncOpenAI, memory_manager: MemoryManager):
        self.client = client
        self.memory = memory_manager

    async def stream_reply(self, user_message: str) -> AsyncGenerator[str, None]:
        """
        Yield SSE-formatted lines:
          data: {"type": "chunk", "text": "..."}
          data: {"type": "done"}
          data: {"type": "auto_saved", "events": [...], "notes": [...], "websites": [...]}
          data: {"type": "error", "message": "..."}
        """
        # Build system prompt with all context
        calendar_ctx = build_calendar_context(days=14)
        notes_ctx = build_notes_context()
        tasks_ctx = build_tasks_context()
        websites_ctx = build_websites_context()
        system_prompt = self.memory.build_system_prompt(
            user_message,
            calendar_context=calendar_ctx,
            notes_context=notes_ctx,
            tasks_context=tasks_ctx,
            websites_context=websites_ctx,
        )

        context_window = self.memory.get_context_window()
        messages = [{"role": "system", "content": system_prompt}] + context_window

        full_response = ""

        try:
            stream = await self.client.chat.completions.create(
                model=MODEL,
                messages=messages,
                stream=True,
                temperature=0.7,
                max_tokens=2048,
            )

            async for chunk in stream:
                text = chunk.choices[0].delta.content or ""
                if text:
                    full_response += text
                    yield f"data: {json.dumps({'type': 'chunk', 'text': text})}\n\n"

        except Exception as e:
            logger.error(f"Streaming error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
            return

        # Store assistant reply in memory
        self.memory.add_assistant_message(full_response)

        yield f"data: {json.dumps({'type': 'done'})}\n\n"

        # Auto-extraction runs in background — does not block the SSE response
        asyncio.create_task(self._run_extraction(user_message, full_response))

    async def _run_extraction(self, user_message: str, full_response: str) -> None:
        try:
            extracted = await self._extract_from_exchange(user_message, full_response)
            await self._save_extracted(extracted)
        except Exception as e:
            logger.warning(f"Auto-extraction failed: {e}")

    async def _extract_from_exchange(self, user_msg: str, assistant_msg: str) -> dict:
        today = datetime.now(timezone.utc).date().isoformat()
        prompt = f"""Given this conversation exchange, extract any clearly mentioned items.

User said: "{user_msg[:500]}"
Assistant said: "{assistant_msg[:1000]}"

Extract ONLY items that are clearly and explicitly mentioned with specific details. Do NOT invent items.

Return JSON with this exact structure:
{{
  "events": [{{"title": "...", "description": "...", "start_date": "YYYY-MM-DD", "end_date": null, "all_day": true}}],
  "notes": [{{"title": "...", "content": "..."}}],
  "websites": [{{"title": "...", "url": "https://...", "description": "..."}}]
}}

Rules:
- events: ONLY if the user explicitly tells you to save, add, or create an entry in their calendar — they must directly reference their calendar or use a clear save command (e.g. "add to my calendar", "save this event", "create a calendar entry", "put this in my calendar"). Do NOT create events just because a date, event name, or activity is mentioned — even if the user says "I have a meeting on Friday" or "there's a dance class next week" or "remind me about X", that is NOT enough. The user must explicitly say to save it to the calendar. start_date must be YYYY-MM-DD format. Today is {today}.
- notes: ONLY if the user explicitly asks to save, note, write down, or record something (e.g. "save this", "make a note", "note this down", "remember this for me", "keep a record of"). Never save based on importance alone — the user must have stated the intent to save.
- websites: ONLY if the user explicitly asks to save, bookmark, or add a website (e.g. "save this website", "bookmark this", "add this link", "keep this URL"). Do NOT save a URL just because it is mentioned in passing — phrases like "I was reading openai.com", "check out https://github.com", "the docs are at https://fastapi.tiangolo.com", or "visit X for more info" are NOT save requests. The user must use a direct save/bookmark command.
- Return empty arrays if nothing clearly qualifies
- Return ONLY valid JSON, no markdown"""

        response = await self.client.chat.completions.create(
            model=EXTRACTION_MODEL,
            messages=[{"role": "user", "content": prompt}],
            max_tokens=500,
            temperature=0,
        )
        text = response.choices[0].message.content or "{}"
        cleaned = re.sub(r"```(?:json)?\n?", "", text).replace("```", "").strip()
        return json.loads(cleaned)

    async def _save_extracted(self, data: dict) -> dict:
        from services.calendar import create_event
        from services.notes import create_note
        from services.websites import create_website

        saved_events = []
        saved_notes = []
        saved_websites = []

        for ev in data.get("events", []):
            if ev.get("title") and ev.get("start_date") and re.match(r"^\d{4}-\d{2}-\d{2}$", ev["start_date"]):
                try:
                    saved = create_event({**ev, "all_day": ev.get("all_day", True)})
                    saved_events.append({"id": saved["id"], "title": saved["title"]})
                except Exception as e:
                    logger.warning(f"Failed to save event: {e}")

        for note in data.get("notes", []):
            if note.get("title") and note.get("content"):
                try:
                    saved = create_note({**note, "ai_created": True})
                    saved_notes.append({"id": saved["id"], "title": saved["title"]})
                except Exception as e:
                    logger.warning(f"Failed to save note: {e}")

        for site in data.get("websites", []):
            if site.get("title") and site.get("url", "").startswith("http"):
                try:
                    saved = create_website({**site, "ai_created": True})
                    saved_websites.append({"id": saved["id"], "title": saved["title"]})
                except Exception as e:
                    logger.warning(f"Failed to save website: {e}")

        return {"events": saved_events, "notes": saved_notes, "websites": saved_websites}
