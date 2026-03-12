"""
Conversation persistence: saves full session logs and generates summarized notes.
"""

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from openai import OpenAI

logger = logging.getLogger(__name__)

CONVERSATIONS_DIR = Path(__file__).parent.parent / "data" / "conversations"
NOTES_DIR = Path(__file__).parent.parent / "data" / "notes"

SUMMARIZE_PROMPT = """You are a summarization assistant. Given the following conversation transcript, write a clear, structured Markdown note summarizing:
- The main topics discussed
- Key decisions or conclusions
- Any personal information the user shared
- Any tasks, reminders, or follow-ups mentioned

Keep the summary concise but comprehensive. Use bullet points and headers.

Transcript:
{transcript}"""


def _timestamp() -> str:
    return datetime.now().strftime("%Y-%m-%d_%H-%M-%S")


def save_and_summarize(messages: List[Dict], client: OpenAI, strong_memory=None) -> Tuple[str, int, List[str], int, int]:
    """
    1. Save full message log to data/conversations/<timestamp>.json
    2. Summarize with GPT-4o
    3. Save summary to data/notes/<timestamp>.md
    4. Scan summary for personal info not yet in strong memory and save new entries
    5. Consolidate all strong memory entries per entity into single profiles
    6. Return (summary_text, new_memories_count, new_memories_list, mem_before, mem_after)
    """
    CONVERSATIONS_DIR.mkdir(parents=True, exist_ok=True)
    NOTES_DIR.mkdir(parents=True, exist_ok=True)

    ts = _timestamp()

    # Save full conversation log
    conv_path = CONVERSATIONS_DIR / f"{ts}.json"
    conv_path.write_text(
        json.dumps({"timestamp": ts, "messages": messages}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    logger.info(f"Conversation saved: {conv_path}")

    # Build transcript for summarization
    transcript_lines = []
    for msg in messages:
        role = msg.get("role", "unknown").capitalize()
        content = msg.get("content", "")
        transcript_lines.append(f"{role}: {content}")
    transcript = "\n".join(transcript_lines)

    if not transcript.strip():
        summary = "_No messages to summarize._"
    else:
        try:
            response = client.chat.completions.create(
                model="qwen-max",
                messages=[
                    {
                        "role": "user",
                        "content": SUMMARIZE_PROMPT.format(transcript=transcript),
                    }
                ],
                temperature=0.3,
                max_tokens=1000,
            )
            summary = response.choices[0].message.content
        except Exception as e:
            logger.error(f"Summarization failed: {e}")
            summary = f"_Summarization failed: {e}_"

    # Save note
    note_path = NOTES_DIR / f"{ts}.md"
    note_path.write_text(
        f"# Conversation Note\n_Session: {ts}_\n\n{summary}\n",
        encoding="utf-8",
    )
    logger.info(f"Note saved: {note_path}")

    # Scan summary for personal info missed during the conversation
    new_memories_count = 0
    new_memories_list = []
    if strong_memory and summary and not summary.startswith("_"):
        try:
            new_memories_count, new_memories_list = strong_memory.extract_from_summary(summary)
            logger.info(f"Post-summary memory scan: {new_memories_count} new entries saved")
        except Exception as e:
            logger.warning(f"Post-summary memory scan failed: {e}")

    # Consolidate all strong memory entries — merge fragments per entity into one profile
    mem_before, mem_after = 0, 0
    if strong_memory:
        try:
            mem_before, mem_after = strong_memory.consolidate()
        except Exception as e:
            logger.warning(f"Memory consolidation failed: {e}")

    return summary, new_memories_count, new_memories_list, mem_before, mem_after
