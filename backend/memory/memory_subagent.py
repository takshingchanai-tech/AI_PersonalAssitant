"""
Memory Sub-Agent: autonomous ReAct loop that decides what to save and retrieve.

Replaces the coordinator pattern in manager.py where every step was explicit.
The LLM (gpt-4o-mini) reads the user message and calls whichever tools it needs,
in whatever order, zero or more times, until it signals finish_reason=="stop".
"""

import json
import logging
from dataclasses import dataclass, field
from typing import List, Dict, Optional
from openai import OpenAI

logger = logging.getLogger(__name__)

MAX_ITERATIONS = 6

MEMORY_SUBAGENT_SYSTEM_PROMPT = """You are a memory sub-agent. Your job is to handle memory for an AI assistant by deciding what information to save and what to retrieve from long-term storage.

You have four tools available:

1. save_to_rag(content) — Save user-requested notes to long-term storage. Call this ONLY when the user explicitly wants something saved, remembered, logged, or stored (e.g. "remember this", "save this", "log this", "keep a note of").

2. extract_personal_facts() — Extract and save personal information about the user or people in their life. Call this when the user reveals personal details: their own name, job, location, preferences, family members, friends, relationships, hobbies, etc. This covers *implicit* mentions too (e.g. "my brother just got a job" → call this).

3. retrieve_rag_notes(query) — Retrieve semantically relevant saved notes. Call this when saved notes might exist that are relevant to the user's message.

4. retrieve_personal_facts(query) — Retrieve personal context. Call this when personal facts about the user or people in their life might be relevant.

Decision rules:
- ALWAYS call retrieve_personal_facts when the user asks about themselves, their profile, their preferences, their history, or anything personal (e.g. "tell me about me", "what do you know about me", "who am I", "what are my interests", "do you remember me").
- ALWAYS call retrieve_personal_facts at the start of every conversation turn — personal context nearly always helps.
- For a casual factual question ("What is the capital of France?") → still call retrieve_personal_facts in case personal context is relevant.
- For personal info revelation → call extract_personal_facts.
- For explicit save request → call save_to_rag.
- For both → call all relevant tools.
- Stop when you have performed all relevant memory operations. Do not call tools unnecessarily."""

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "save_to_rag",
            "description": "Save a note or piece of information to long-term RAG memory. Call this ONLY when the user explicitly requests saving/remembering something.",
            "parameters": {
                "type": "object",
                "properties": {
                    "content": {
                        "type": "string",
                        "description": "The content to save. Should be the user's message or the specific information they want stored.",
                    }
                },
                "required": ["content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "extract_personal_facts",
            "description": "Extract and save personal information about the user or people in their life from the current message. Call this when personal facts are revealed (name, job, family, relationships, preferences, etc.).",
            "parameters": {
                "type": "object",
                "properties": {},
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "retrieve_rag_notes",
            "description": "Retrieve relevant saved notes from long-term RAG memory.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query to find relevant saved notes.",
                    }
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "retrieve_personal_facts",
            "description": "Retrieve personal facts about the user or people in their life from long-term memory.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query to find relevant personal facts.",
                    }
                },
                "required": ["query"],
            },
        },
    },
]


@dataclass
class MemoryState:
    rag_saved: bool = False
    strong_saved: bool = False
    rag_records: List[Dict] = field(default_factory=list)
    strong_records: List[Dict] = field(default_factory=list)


@dataclass
class MemoryResult:
    rag_triggered: bool
    strong_updated: bool
    memory_context: str


class MemorySubAgent:
    def __init__(self, client: OpenAI, short_term, strong, rag):
        self.client = client
        self.short_term = short_term
        self.strong = strong
        self.rag = rag
        self.user_message: str = ""
        self.last_assistant: Optional[str] = None

    def run(self, user_message: str) -> MemoryResult:
        self.user_message = user_message

        # Find last assistant message for context in extract_personal_facts
        all_msgs = self.short_term.get_all()
        self.last_assistant = next(
            (m["content"] for m in reversed(all_msgs) if m["role"] == "assistant"),
            None,
        )

        task_message = self._build_task()
        messages = [
            {"role": "system", "content": MEMORY_SUBAGENT_SYSTEM_PROMPT},
            {"role": "user", "content": task_message},
        ]

        state = MemoryState()

        for iteration in range(MAX_ITERATIONS):
            response = self.client.chat.completions.create(
                model="qwen-turbo",
                messages=messages,
                tools=TOOLS,
                tool_choice="auto",
                temperature=0,
            )

            choice = response.choices[0]
            messages.append(choice.message.model_dump(exclude_unset=False))

            if choice.finish_reason == "stop":
                logger.info(f"Memory sub-agent finished after {iteration + 1} iteration(s)")
                break

            if not choice.message.tool_calls:
                logger.debug("Memory sub-agent: no tool calls, stopping")
                break

            for tool_call in choice.message.tool_calls:
                result_text = self._dispatch(tool_call, state)
                logger.info(f"Memory sub-agent tool: {tool_call.function.name} → {result_text[:80]}")
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": result_text,
                })
        else:
            logger.warning("Memory sub-agent hit MAX_ITERATIONS cap")

        return MemoryResult(
            rag_triggered=state.rag_saved,
            strong_updated=state.strong_saved,
            memory_context=self._format_context(state),
        )

    def _build_task(self) -> str:
        personal_keywords = [
            "tell me about me", "about me", "what do you know", "who am i",
            "my interests", "my preferences", "remember me", "my profile",
            "do you know me", "what have i", "my hobbies", "my name",
        ]
        is_personal_query = any(kw in self.user_message.lower() for kw in personal_keywords)
        hint = (
            "\nIMPORTANT: This message is asking about the user personally. "
            "You MUST call retrieve_personal_facts first.\n"
            if is_personal_query else ""
        )
        return (
            f"User message: {self.user_message}\n"
            f"{hint}\n"
            "Decide which memory operations to perform:\n"
            "1. Save operations: should anything be saved to RAG or strong memory?\n"
            "2. Retrieval operations: what context should be fetched to help the main assistant?\n\n"
            "Call the appropriate tools, then stop."
        )

    def _dispatch(self, tool_call, state: MemoryState) -> str:
        name = tool_call.function.name
        try:
            args = json.loads(tool_call.function.arguments) if tool_call.function.arguments else {}
        except json.JSONDecodeError:
            args = {}

        match name:
            case "save_to_rag":
                content = args.get("content", self.user_message)
                self.rag.save(content)
                state.rag_saved = True
                return f"Saved to RAG memory: {content[:80]}"

            case "extract_personal_facts":
                updated = self.strong.extract_and_save(self.user_message, self.last_assistant)
                state.strong_saved = updated
                return "Personal facts extracted and saved." if updated else "No new personal facts found."

            case "retrieve_rag_notes":
                query = args.get("query", self.user_message)
                records = self.rag.retrieve(query)
                state.rag_records.extend(records)
                return self.rag.format_for_prompt(records) or "No relevant notes found."

            case "retrieve_personal_facts":
                query = args.get("query", self.user_message)
                records = self.strong.retrieve(query)
                state.strong_records.extend(records)
                return self.strong.format_for_prompt(records) or "No personal facts found."

            case _:
                logger.warning(f"Memory sub-agent: unknown tool '{name}'")
                return f"Unknown tool: {name}"

    def _format_context(self, state: MemoryState) -> str:
        sections = []

        strong_text = self.strong.format_for_prompt(state.strong_records)
        if strong_text:
            sections.append("--- Personal context (remembered across sessions) ---\n" + strong_text)

        rag_text = self.rag.format_for_prompt(state.rag_records)
        if rag_text:
            sections.append("--- Saved notes relevant to this conversation ---\n" + rag_text)

        return "\n\n".join(sections)
