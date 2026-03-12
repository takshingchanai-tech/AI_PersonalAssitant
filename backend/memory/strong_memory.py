"""
Strong (long-term) memory: personal information about the user, their friends, relatives.
Saved to data/strong_memory.json. Retrieved by keyword/name matching.
"""

import json
import uuid
import logging
import re
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from openai import OpenAI

logger = logging.getLogger(__name__)


def _normalise(text: str) -> str:
    """Lowercase + normalise unicode (e.g. smart quotes → straight) for duplicate checks."""
    return unicodedata.normalize("NFKD", text).lower().strip()

STRONG_MEMORY_PATH = Path(__file__).parent.parent.parent / "data" / "strong_memory.json"

RELATIONAL_KEYWORDS = [
    "my wife", "my husband", "my partner", "my boyfriend", "my girlfriend",
    "my mother", "my mom", "my father", "my dad", "my parents",
    "my sister", "my brother", "my sibling",
    "my son", "my daughter", "my child", "my children", "my kid", "my kids",
    "my friend", "my best friend", "my colleague", "my coworker", "my boss",
    "my manager", "my employee", "my cousin", "my aunt", "my uncle",
    "my grandmother", "my grandfather", "my grandparent",
    "my roommate", "my neighbor", "my mentor",
]

EXTRACT_SYSTEM_PROMPT = """You are a personal information extractor.

You will receive a short conversation snippet: optionally the AI's most recent message (for context), then the user's reply. Extract any personal information about the user or people in their life — including names, age, job, relationships, preferences, hobbies, favourite things, experiences, or traits.

IMPORTANT: Use the AI message as context to interpret short or ambiguous user replies.
Example: AI asks "What is your favourite team?" and user replies "Arsenal" → extract the user's favourite team as Arsenal.

Respond ONLY with a JSON array. Each item has:
- entity_type: "self" | "family" | "friend" | "colleague" | "other"
- entity_name: the person's name, or "user" if the info is about the user themselves
- info: a concise factual statement. For entity_type "self", ALWAYS start with "The user" — never use the user's actual name (write "The user's favourite team is Arsenal", not "Alex's favourite team is Arsenal")
- raw_context: the original user phrase that contained this info

If no personal information is found, respond with: []

Examples:
AI: "What is your favourite sport?"
User: "football, I support Arsenal"
Response: [{"entity_type": "self", "entity_name": "user", "info": "The user's favourite sport is football and they support Arsenal", "raw_context": "football, I support Arsenal"}]

AI: "Do you have any siblings?"
User: "yeah a sister called Emma, she's a doctor"
Response: [{"entity_type": "family", "entity_name": "Emma", "info": "Emma is the user's sister and a doctor", "raw_context": "yeah a sister called Emma, she's a doctor"}]

User: "What's the weather like today?"
Response: []"""


class StrongMemory:
    def __init__(self, client: OpenAI):
        self.client = client
        self._ensure_file()

    def _ensure_file(self):
        STRONG_MEMORY_PATH.parent.mkdir(parents=True, exist_ok=True)
        if not STRONG_MEMORY_PATH.exists():
            STRONG_MEMORY_PATH.write_text("[]", encoding="utf-8")

    def _load(self) -> List[Dict]:
        try:
            return json.loads(STRONG_MEMORY_PATH.read_text(encoding="utf-8"))
        except Exception:
            return []

    def _save(self, records: List[Dict]):
        STRONG_MEMORY_PATH.write_text(
            json.dumps(records, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    def extract_and_save(self, user_message: str, last_assistant_message: str = None) -> bool:
        """Extract personal info from user message and save new entries. Returns True if new info saved."""
        try:
            messages = [{"role": "system", "content": EXTRACT_SYSTEM_PROMPT}]
            # Include the preceding AI message so short replies can be interpreted in context
            # e.g. AI: "What's your favourite team?" → User: "Arsenal"
            if last_assistant_message:
                messages.append({"role": "assistant", "content": last_assistant_message})
            messages.append({"role": "user", "content": user_message})

            response = self.client.chat.completions.create(
                model="qwen-turbo",
                messages=messages,
                temperature=0,
                max_tokens=500,
            )
            raw = response.choices[0].message.content.strip()
            # Strip markdown code fences if present
            raw = re.sub(r"^```(?:json)?\s*", "", raw)
            raw = re.sub(r"\s*```$", "", raw)
            extracted = json.loads(raw)
        except Exception as e:
            logger.warning(f"Strong memory extraction failed: {e}")
            return False

        if not extracted:
            return False

        records = self._load()
        added = 0
        for item in extracted:
            # Avoid duplicates: skip if same entity_name + info already exists
            duplicate = any(
                _normalise(r.get("entity_name", "")) == _normalise(item.get("entity_name", ""))
                and _normalise(r.get("info", "")) == _normalise(item.get("info", ""))
                for r in records
            )
            if not duplicate:
                records.append({
                    "id": str(uuid.uuid4()),
                    "entity_type": item.get("entity_type", "other"),
                    "entity_name": item.get("entity_name", "unknown"),
                    "info": item.get("info", ""),
                    "raw_context": item.get("raw_context", user_message),
                    "timestamp": datetime.utcnow().isoformat(),
                })
                added += 1

        if added > 0:
            self._save(records)
            logger.info(f"Strong memory: saved {added} new entries")
            return True
        return False

    def retrieve(self, user_message: str) -> List[Dict]:
        """Return relevant strong memories for the user message."""
        records = self._load()
        if not records:
            return []

        message_lower = user_message.lower()
        matched = []
        seen_ids = set()

        for record in records:
            if record["id"] in seen_ids:
                continue

            # Always inject the user's own info — it's always relevant context
            if record.get("entity_type") == "self":
                matched.append(record)
                seen_ids.add(record["id"])
                continue

            name_lower = record.get("entity_name", "").lower()
            # Match by proper noun (entity name appears in message)
            if name_lower and name_lower in message_lower:
                matched.append(record)
                seen_ids.add(record["id"])
                continue

            # Match by relational keyword — only for records whose entity_type
            # corresponds to the relationship keyword used
            KEYWORD_TO_TYPES = {
                "my wife": ["family"], "my husband": ["family"],
                "my partner": ["family"], "my boyfriend": ["family"],
                "my girlfriend": ["family"],
                "my mother": ["family"], "my mom": ["family"],
                "my father": ["family"], "my dad": ["family"],
                "my parents": ["family"],
                "my sister": ["family"], "my brother": ["family"],
                "my sibling": ["family"],
                "my son": ["family"], "my daughter": ["family"],
                "my child": ["family"], "my children": ["family"],
                "my kid": ["family"], "my kids": ["family"],
                "my friend": ["friend"], "my best friend": ["friend"],
                "my colleague": ["colleague"], "my coworker": ["colleague"],
                "my boss": ["colleague"], "my manager": ["colleague"],
                "my employee": ["colleague"],
                "my cousin": ["family"], "my aunt": ["family"],
                "my uncle": ["family"], "my grandmother": ["family"],
                "my grandfather": ["family"], "my grandparent": ["family"],
                "my roommate": ["other"], "my neighbor": ["other"],
                "my mentor": ["other"],
            }
            entity_type = record.get("entity_type", "other")
            for kw, types in KEYWORD_TO_TYPES.items():
                if kw in message_lower and entity_type in types:
                    matched.append(record)
                    seen_ids.add(record["id"])
                    break

        return matched

    def extract_from_summary(self, summary_text: str) -> Tuple[int, List[str]]:
        """
        Scan the end-of-conversation summary for personal info not yet in strong memory.
        Saves any new entries found.
        Returns (count_new_saved, list_of_info_strings).
        """
        SUMMARY_EXTRACT_PROMPT = """You are extracting personal information from a conversation summary.

Read the summary carefully and extract EVERY personal fact about the user or people in their life:
names, age, job, location, relationships, preferences, hobbies, favourite things (teams, food, music, etc.),
experiences, opinions, and any other personal traits.

Be thorough — if the summary mentions it, extract it.

Respond ONLY with a JSON array. Each item has:
- entity_type: "self" | "family" | "friend" | "colleague" | "other"
- entity_name: the person's name, or "user" if the info is about the user themselves
- info: a concise factual statement. For entity_type "self", ALWAYS start with "The user" — never use the user's actual name (write "The user's favourite team is Arsenal", not "Alex's favourite team is Arsenal")
- raw_context: the exact phrase from the summary this came from

If nothing personal is found, respond with: []"""

        try:
            response = self.client.chat.completions.create(
                model="qwen-turbo",
                messages=[
                    {"role": "system", "content": SUMMARY_EXTRACT_PROMPT},
                    {"role": "user", "content": summary_text},
                ],
                temperature=0,
                max_tokens=1000,
            )
            raw = response.choices[0].message.content.strip()
            raw = re.sub(r"^```(?:json)?\s*", "", raw)
            raw = re.sub(r"\s*```$", "", raw)
            extracted = json.loads(raw)
        except Exception as e:
            logger.warning(f"Summary memory extraction failed: {e}")
            return 0, []

        if not extracted:
            return 0, []

        records = self._load()
        new_info_strings = []
        added = 0

        for item in extracted:
            duplicate = any(
                _normalise(r.get("entity_name", "")) == _normalise(item.get("entity_name", ""))
                and _normalise(r.get("info", "")) == _normalise(item.get("info", ""))
                for r in records
            )
            if not duplicate:
                records.append({
                    "id": str(uuid.uuid4()),
                    "entity_type": item.get("entity_type", "other"),
                    "entity_name": item.get("entity_name", "unknown"),
                    "info": item.get("info", ""),
                    "raw_context": item.get("raw_context", ""),
                    "timestamp": datetime.utcnow().isoformat(),
                    "source": "summary",
                })
                new_info_strings.append(item.get("info", ""))
                added += 1

        if added > 0:
            self._save(records)
            logger.info(f"Summary scan: saved {added} new strong memory entries")

        return added, new_info_strings

    def consolidate(self) -> Tuple[int, int]:
        """
        Group all records by entity_name, then merge each group with more than
        one entry into a single comprehensive record via GPT-4o.
        Replaces the fragmented entries in-place.
        Returns (records_before, records_after).
        """
        CONSOLIDATE_PROMPT = """You are merging several personal-information facts about one person into a single comprehensive profile sentence or short paragraph.

Rules:
- Keep ALL distinct facts — do not drop anything
- If two facts contradict (e.g. two different names), keep the more specific / most recent one and note it
- For the user themselves, ALWAYS start with "The user" — never use their actual name
- Write naturally, not as a list
- Be concise but complete

Respond ONLY with a JSON object:
{"info": "<merged profile text>"}"""

        from collections import defaultdict

        records = self._load()
        before = len(records)
        if before < 2:
            return before, before

        # Group by entity_name (case-insensitive)
        groups: dict = defaultdict(list)
        for r in records:
            groups[_normalise(r.get("entity_name", "unknown"))].append(r)

        new_records = []
        for _, group in groups.items():
            if len(group) == 1:
                new_records.append(group[0])
                continue

            # Build the fact list for this entity
            representative = group[-1]  # use most recent for metadata
            facts_text = "\n".join(f"- {r['info']}" for r in group)
            entity_label = f"{representative.get('entity_name','?')} ({representative.get('entity_type','?')})"

            try:
                response = self.client.chat.completions.create(
                    model="qwen-turbo",
                    messages=[
                        {"role": "system", "content": CONSOLIDATE_PROMPT},
                        {"role": "user", "content": f"Person: {entity_label}\nFacts:\n{facts_text}"},
                    ],
                    temperature=0,
                    max_tokens=400,
                )
                raw = response.choices[0].message.content.strip()
                raw = re.sub(r"^```(?:json)?\s*", "", raw)
                raw = re.sub(r"\s*```$", "", raw)
                merged_info = json.loads(raw).get("info", facts_text)
            except Exception as e:
                logger.warning(f"Consolidation failed for {entity_label}: {e}")
                new_records.extend(group)  # keep originals on failure
                continue

            new_records.append({
                "id": str(uuid.uuid4()),
                "entity_type": representative.get("entity_type", "other"),
                "entity_name": representative.get("entity_name", "unknown"),
                "info": merged_info,
                "raw_context": f"consolidated from {len(group)} entries",
                "timestamp": datetime.utcnow().isoformat(),
                "source": "consolidated",
            })

        after = len(new_records)
        if after < before:
            self._save(new_records)
            logger.info(f"Memory consolidation: {before} entries → {after} profiles ({before - after} merged)")

        return before, after

    def format_for_prompt(self, records: List[Dict]) -> str:
        if not records:
            return ""
        lines = []
        for r in records:
            lines.append(f"- {r['info']}")
        return "\n".join(lines)
