"""
Agent: SSE streaming chat with terminal tool-calling loop.
Auto-extracts events/notes/websites after each turn.
"""

import asyncio
import functools
import json
import logging
import re
from datetime import datetime, timezone
from typing import AsyncGenerator

from openai import AsyncOpenAI

from memory.manager import MemoryManager
from services.terminal import run_command
from services.web_fetch import fetch_url, web_search
from utils.context_builder import (
    build_calendar_context,
    build_notes_context,
    build_tasks_context,
    build_websites_context,
)

logger = logging.getLogger(__name__)

MODEL = "qwen-max"
EXTRACTION_MODEL = "qwen-turbo"
MAX_TOOL_ROUNDS = 10  # hard cap on tool-call iterations per turn

_SEARCH_KEYWORDS = [
    "search", "look up", "lookup", "find", "what is", "what are", "who is",
    "where is", "how to", "best", "top", "rank", "recommend", "news",
    "weather", "price", "travel", "places", "things to", "tell me about",
    "latest", "current", "today", "buy", "restaurant", "hotel", "review",
]
_TERMINAL_KEYWORDS = [
    "open", "run", "create", "delete", "move", "copy", "install", "git",
    "terminal", "command", "file", "folder", "screenshot", "volume",
    "quit", "kill", "start", "launch", "check my", "show me my",
]


def _pick_tool_choice(msg: str) -> dict | str:
    """Force a specific tool when the message clearly calls for it."""
    lower = msg.lower()
    if any(k in lower for k in _SEARCH_KEYWORDS):
        return {"type": "function", "function": {"name": "web_search"}}
    if any(k in lower for k in _TERMINAL_KEYWORDS):
        return {"type": "function", "function": {"name": "run_terminal_command"}}
    return "auto"

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "run_terminal_command",
            "description": (
                "Execute any shell command on the user's Mac computer. "
                "Use this whenever the user asks you to run something, check the system, "
                "manage files, use git, install packages, run scripts, search directories, "
                "read file contents, check processes, network info, or anything that "
                "requires the terminal. Decide autonomously when a terminal command would "
                "help answer the user's request better."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "command": {
                        "type": "string",
                        "description": "The shell command to execute (runs in zsh on macOS)",
                    },
                    "cwd": {
                        "type": "string",
                        "description": "Working directory for the command (optional, defaults to home dir)",
                    },
                },
                "required": ["command"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": (
                "Search Google and get a list of result links. "
                "ALWAYS use this when the user asks you to search for anything: "
                "travel, news, recommendations, prices, weather, people, places, how-to, etc. "
                "Do NOT rely on training knowledge — search first, then call fetch_webpage "
                "on the best result URL to read the full content."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query (e.g. 'things to see in Kyoto Japan')",
                    },
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "fetch_webpage",
            "description": (
                "Fetch and read the full content of a specific URL. "
                "Use this when you have a specific page to read (e.g. a Wikipedia article, "
                "a news article, documentation page, or any direct URL)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "The full URL to fetch (must start with http:// or https://)",
                    },
                },
                "required": ["url"],
            },
        },
    },
]


class StreamingAgent:
    def __init__(self, client: AsyncOpenAI, memory_manager: MemoryManager):
        self.client = client
        self.memory = memory_manager

    async def stream_reply(self, user_message: str) -> AsyncGenerator[str, None]:
        """
        Yield SSE-formatted lines:
          data: {"type": "chunk", "text": "..."}
          data: {"type": "terminal_block", "cmd": "...", "output": "...", "exit_code": 0}
          data: {"type": "done"}
          data: {"type": "error", "message": "..."}
        """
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

        messages = [{"role": "system", "content": system_prompt}] + self.memory.get_context_window()
        full_response = ""  # accumulates all text across tool rounds (for memory)

        try:
            for round_num in range(MAX_TOOL_ROUNDS):
                tool_calls_acc = {}  # index -> accumulated tool call dict
                current_text = ""   # text emitted in this round
                finish_reason = None

                # First round: force the right tool based on message keywords.
                # Subsequent rounds (after tool results): let model decide freely.
                tool_choice = _pick_tool_choice(user_message) if round_num == 0 else "auto"

                stream = await self.client.chat.completions.create(
                    model=MODEL,
                    messages=messages,
                    tools=TOOLS,
                    tool_choice=tool_choice,
                    stream=True,
                    temperature=0.7,
                    max_tokens=2048,
                )

                async for chunk in stream:
                    choice = chunk.choices[0]
                    delta = choice.delta
                    if choice.finish_reason:
                        finish_reason = choice.finish_reason

                    # Stream text to client
                    if delta.content:
                        current_text += delta.content
                        full_response += delta.content
                        yield f"data: {json.dumps({'type': 'chunk', 'text': delta.content})}\n\n"

                    # Accumulate tool call deltas
                    if delta.tool_calls:
                        for tc in delta.tool_calls:
                            idx = tc.index
                            if idx not in tool_calls_acc:
                                tool_calls_acc[idx] = {
                                    "id": "",
                                    "type": "function",
                                    "function": {"name": "", "arguments": ""},
                                }
                            if tc.id:
                                tool_calls_acc[idx]["id"] = tc.id
                            if tc.function and tc.function.name:
                                tool_calls_acc[idx]["function"]["name"] = tc.function.name
                            if tc.function and tc.function.arguments is not None:
                                tool_calls_acc[idx]["function"]["arguments"] += tc.function.arguments

                if tool_calls_acc:
                    tool_calls_list = [tool_calls_acc[i] for i in sorted(tool_calls_acc)]

                    # Append assistant message with tool_calls
                    messages.append({
                        "role": "assistant",
                        "content": current_text or None,
                        "tool_calls": tool_calls_list,
                    })

                    # Execute each tool call
                    for tc in tool_calls_list:
                        tool_name = tc["function"]["name"]
                        try:
                            args = json.loads(tc["function"]["arguments"])
                        except (json.JSONDecodeError, ValueError):
                            args = {}

                        if tool_name == "run_terminal_command":
                            cmd = args.get("command", "")
                            cwd = args.get("cwd", None)

                            logger.info(f"[terminal] Running: {cmd!r} (cwd={cwd})")
                            loop = asyncio.get_running_loop()
                            result = await loop.run_in_executor(
                                None, functools.partial(run_command, cmd, cwd)
                            )

                            # Send terminal block to frontend
                            yield f"data: {json.dumps({'type': 'terminal_block', 'cmd': result['cmd'], 'output': result['output'], 'exit_code': result['exit_code']})}\n\n"

                            # Append tool result for next LLM call
                            messages.append({
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": result["output"],
                            })

                        elif tool_name == "web_search":
                            query = args.get("query", "")
                            logger.info(f"[web_search] Query: {query!r}")
                            loop = asyncio.get_running_loop()
                            result = await loop.run_in_executor(None, web_search, query)

                            engine = result.get("engine", "google")
                            yield f"data: {json.dumps({'type': 'web_fetch', 'url': f'Search: {query}', 'title': f'{engine.title()} search: {query}', 'error': result['error']})}\n\n"

                            tool_content = (
                                result["content"]
                                if not result["error"]
                                else f"Search failed: {result['error']}"
                            )
                            messages.append({
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": tool_content,
                            })

                        elif tool_name == "fetch_webpage":
                            url = args.get("url", "")
                            logger.info(f"[web_fetch] Fetching: {url}")
                            loop = asyncio.get_running_loop()
                            result = await loop.run_in_executor(
                                None, fetch_url, url
                            )

                            # Send web fetch block to frontend
                            yield f"data: {json.dumps({'type': 'web_fetch', 'url': result['url'], 'title': result['title'], 'error': result['error']})}\n\n"

                            tool_content = (
                                f"Title: {result['title']}\nURL: {result['url']}\n\n{result['content']}"
                                if not result["error"]
                                else f"Error fetching {url}: {result['error']}"
                            )
                            messages.append({
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": tool_content,
                            })

                    # Loop back for the AI to process tool results
                    continue

                # finish_reason == "stop" (or no tool calls)
                break

        except Exception as e:
            logger.error(f"Streaming error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
            return

        self.memory.add_assistant_message(full_response)
        yield f"data: {json.dumps({'type': 'done'})}\n\n"

        # Auto-extraction runs in background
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
