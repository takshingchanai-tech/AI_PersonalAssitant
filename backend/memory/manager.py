"""
Memory manager: thin adapter over MemorySubAgent + short-term window.
Adapted for CombinedAgent: build_system_prompt also injects calendar events and relevant notes.
"""

import logging
from typing import Optional, Tuple
from openai import OpenAI
from memory.short_term import ShortTermMemory
from memory.strong_memory import StrongMemory
from memory.rag_memory import RAGMemory
from memory.memory_subagent import MemorySubAgent, MemoryResult

logger = logging.getLogger(__name__)


class MemoryManager:
    def __init__(self, client: OpenAI):
        self.short_term = ShortTermMemory()
        self.strong = StrongMemory(client)
        self.rag = RAGMemory(client)
        self.subagent = MemorySubAgent(client, self.short_term, self.strong, self.rag)
        self._last_result: Optional[MemoryResult] = None

    def process_user_message(self, user_message: str) -> Tuple[bool, bool]:
        """
        Delegate all memory decisions to the MemorySubAgent (ReAct loop).
        Returns (rag_triggered, strong_memory_updated).
        """
        result = self.subagent.run(user_message)
        self._last_result = result
        return result.rag_triggered, result.strong_updated

    def build_system_prompt(
        self,
        user_message: str,
        calendar_context: str = "",
        notes_context: str = "",
        tasks_context: str = "",
        websites_context: str = "",
    ) -> str:
        """Build system prompt with all memory + productivity context injected."""
        from datetime import datetime, timezone
        today = datetime.now(timezone.utc).date().isoformat()

        sections = [
            f"You are a helpful AI assistant with memory and access to your personal productivity data. Today's date is {today}.\n\n"
            "You help manage calendar events, notes, tasks, and websites. When users explicitly ask to save "
            "something (a note, event, URL, or any information), it will be saved automatically in the background — "
            "do not claim it has already been saved, only confirm that it will be. Be concise, helpful, and proactive."
        ]

        memory_ctx = self._last_result.memory_context if self._last_result else ""
        if memory_ctx:
            sections.append(memory_ctx)
            logger.info("Injected sub-agent memory context into system prompt")

        if calendar_context:
            sections.append("--- Upcoming calendar events (next 14 days) ---\n" + calendar_context)

        if notes_context:
            sections.append("--- Saved notes ---\n" + notes_context)

        if tasks_context:
            sections.append("--- Tasks (○ = pending, ✓ = completed) ---\n" + tasks_context)

        if websites_context:
            sections.append("--- Saved websites/bookmarks ---\n" + websites_context)

        return "\n\n".join(sections)

    def add_user_message(self, content: str):
        self.short_term.add("user", content)

    def add_assistant_message(self, content: str):
        self.short_term.add("assistant", content)

    def get_context_window(self):
        return self.short_term.get_context_window()

    def get_all_messages(self):
        return self.short_term.get_all()

    def clear_session(self):
        self.short_term.clear()

    def message_count(self) -> int:
        return self.short_term.count()
