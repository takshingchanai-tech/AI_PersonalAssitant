# user instruction:
"After building or adding new features to the project or app, always run the tests and check the logs until every new functions and features work properly."

# CLAUDE.md — Combined AI Agent

## How to run

```bash
# One-time: add DashScope key
echo "DASHSCOPE_API_KEY=sk-..." > .env

# Install Python deps
pip3 install -r backend/requirements.txt

# Start backend (MUST run from backend/ dir — absolute imports)
cd backend
python3 -m uvicorn main:app --reload --port 8000

# Start frontend (separate terminal)
cd frontend
npm install   # first time only
npm run dev   # http://localhost:5173
```

## Architecture

| Layer | Location | Description |
|---|---|---|
| FastAPI | `backend/main.py` | All 17 REST + SSE routes |
| Streaming agent | `backend/agent.py` | qwen-max SSE chat + qwen-turbo auto-extraction (events, notes, URLs) |
| Memory manager | `backend/memory/manager.py` | Thin adapter: delegates to MemorySubAgent, injects context |
| Memory sub-agent | `backend/memory/memory_subagent.py` | ReAct loop (qwen-turbo) — decides what to save/retrieve autonomously |
| Short-term memory | `backend/memory/short_term.py` | Session window: first 3 + last 10 messages |
| Strong memory | `backend/memory/strong_memory.py` | Personal facts → `data/strong_memory.json` |
| RAG memory | `backend/memory/rag_memory.py` | User-saved notes → ChromaDB (save intent decided by sub-agent) |
| Conversation pipeline | `backend/conversation.py` | End-session: save log, summarise, extract, consolidate |
| Context builder | `backend/utils/context_builder.py` | Calendar + notes SQL → prompt sections |
| SQLite services | `backend/services/` | notes.py, tasks.py, calendar.py, websites.py |
| Database | `backend/database/db.py` | SQLite schema (FTS5 on notes, WAL mode) |
| Frontend | `frontend/src/` | React 18 + Vite + Zustand; 5 views + voice input/output |

## Memory sub-agent

`memory_subagent.py` runs a **ReAct loop** (Reason → Act → Observe) using `qwen-turbo` with `tool_choice="auto"`. On each user message it decides autonomously which tools to call (up to 6 iterations):

| Tool | When called |
|------|-------------|
| `save_to_rag(content)` | User explicitly wants something saved/remembered/logged |
| `extract_personal_facts()` | User reveals personal info (name, job, family, preferences, etc.) |
| `retrieve_rag_notes(query)` | Relevant saved notes may exist |
| `retrieve_personal_facts(query)` | Personal context may help the main assistant |

The sub-agent replaces the old coordinator pattern where `manager.py` unconditionally called every memory component on every message.

## Import convention

All backend imports are **absolute**. Uvicorn loads `main` as a top-level module — run uvicorn **from within `backend/`**.

## Data directory (auto-created)

```
data/
├── aimanager.db          SQLite: notes, tasks, calendar_events, websites
├── strong_memory.json    Personal entity store (long-term, persists across sessions)
├── chroma_db/            ChromaDB vector store for RAG memory
├── conversations/        Full session logs (JSON, timestamped)
└── notes/                Summarised session notes (Markdown)
```

## Environment

- Python 3.10+ (use `python3`, `pip3`)
- Alibaba DashScope (OpenAI-compatible API at `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`)
- `qwen-max` — chat streaming, end-of-session summarisation
- `qwen-turbo` — memory sub-agent ReAct loop, auto-extraction (events/notes/URLs from chat), personal fact extraction + consolidation
- `text-embedding-v3` — RAG embeddings
- ChromaDB cosine similarity threshold: 0.60
- `.env` file lives at project root (same level as `backend/` and `frontend/`)
