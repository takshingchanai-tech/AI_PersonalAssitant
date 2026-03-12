"""
Short-term memory: keeps all messages for the session in memory.
Context window for LLM: first 3 + last 10 messages (deduped).
"""

from typing import List, Dict


class ShortTermMemory:
    def __init__(self):
        self.messages: List[Dict] = []

    def add(self, role: str, content: str):
        self.messages.append({"role": role, "content": content})

    def get_context_window(self) -> List[Dict]:
        """Return first 3 + last 10 messages, deduped by index."""
        if len(self.messages) <= 13:
            return self.messages[:]

        first_3 = self.messages[:3]
        last_10 = self.messages[-10:]

        # Deduplicate: last_10 may overlap with first_3
        overlap_count = max(0, 3 + 10 - len(self.messages))
        if overlap_count > 0:
            last_10 = self.messages[-(10 - overlap_count):]

        return first_3 + last_10

    def get_all(self) -> List[Dict]:
        return self.messages[:]

    def clear(self):
        self.messages = []

    def count(self) -> int:
        return len(self.messages)
