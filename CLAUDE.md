# user instruction:
"After building or adding new features to the project or app, always run the tests and check the logs until every new functions and features work properly. And update both Readme.md and Claude.md ."

# CLAUDE.md — Combined AI Agent

## How to run

```bash
# One-time: add DashScope key
echo "DASHSCOPE_API_KEY=sk-..." > .env

# Install Python deps
pip3 install -r backend/requirements.txt

# Start backend (MUST run from backend/ dir — absolute imports)
# --host 0.0.0.0 required so physical devices on LAN can reach it
cd backend
python3 -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Start mobile app (separate terminal) — PRIMARY client
cd mobile
npm install   # first time only
npx expo start
# Scan QR with Expo Go on phone
# Physical device: edit mobile/src/config.ts → BACKEND_URL = 'http://<LAN-IP>:8000'

# Start web frontend (optional legacy)
cd frontend
npm install   # first time only
npm run dev   # http://localhost:5173
```

## Architecture

| Layer | Location | Description |
|---|---|---|
| FastAPI | `backend/main.py` | All 17 REST + SSE routes |
| Streaming agent | `backend/agent.py` | qwen-max SSE chat + tool-call loop (terminal, web search/fetch, up to 10 rounds) + qwen-turbo auto-extraction |
| Terminal service | `backend/services/terminal.py` | Run shell commands on host Mac; stdout+stderr merged, 30s timeout, 8000-char cap |
| Web service | `backend/services/web_fetch.py` | `web_search` (Google → DuckDuckGo fallback) + `fetch_url` (clean page text, 6000-char cap) |
| Memory manager | `backend/memory/manager.py` | Thin adapter: delegates to MemorySubAgent, injects context |
| Memory sub-agent | `backend/memory/memory_subagent.py` | ReAct loop (qwen-turbo) — decides what to save/retrieve autonomously |
| Short-term memory | `backend/memory/short_term.py` | Session window: first 3 + last 10 messages |
| Strong memory | `backend/memory/strong_memory.py` | Personal facts → `data/strong_memory.json` |
| RAG memory | `backend/memory/rag_memory.py` | User-saved notes → ChromaDB (save intent decided by sub-agent) |
| Conversation pipeline | `backend/conversation.py` | End-session: save log, summarise, extract, consolidate |
| Context builder | `backend/utils/context_builder.py` | Calendar + notes SQL → prompt sections |
| SQLite services | `backend/services/` | notes.py, tasks.py, calendar.py, websites.py |
| Database | `backend/database/db.py` | SQLite schema (FTS5 on notes, WAL mode) |
| Mobile (primary) | `mobile/src/` | React Native (Expo SDK 54) + Zustand + React Navigation; 5 tabs; SSE via `react-native-sse`; TTS via `expo-speech`; terminal + web_fetch action blocks in chat |
| Web frontend (legacy) | `frontend/src/` | React 18 + Vite + Zustand; 5 views + voice input/output; terminal + web_fetch blocks in chat |

## Agent tool-call loop

`agent.py` iterates up to **10 rounds** per turn. Round 0 keyword-matches the user message to bias `tool_choice`; rounds 1+ use `auto`.

| Tool | Triggers when |
|------|---------------|
| `run_terminal_command` | User asks to run something, manage files, use git, check system state, etc. |
| `web_search` | User asks to search, look up, get news/recommendations/prices, etc. |
| `fetch_webpage` | Agent has a specific URL to read (Wikipedia, docs, news article, etc.) |

SSE events: `chunk` · `terminal_block` `{cmd, output, exit_code}` · `web_fetch` `{url, title, error}` · `done` · `error`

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
- `requests` + `beautifulsoup4` — web search/fetch (added to `requirements.txt`)

## Mobile app (mobile/)

- **Expo SDK 54** managed workflow — runs via Expo Go (no Xcode/Android Studio needed for basic testing)
- **React Native 0.81.5 / React 19** — required to match Expo Go SDK 54
- **react-native-sse** — SSE streaming client (XHR-based, works in Expo Go unlike fetch streaming)
- **expo-speech** — TTS voice output toggle in chat header
- **expo-speech-recognition** — STT voice input (requires `npx expo run:ios` dev build, shows Alert stub in Expo Go)
- **CalendarScreen date input** — plain `TextInput` (YYYY-MM-DD); `@react-native-community/datetimepicker` is installed but NOT in `app.json` plugins (requires dev build, crashes Expo Go)
- **Physical device**: set `BACKEND_URL` in `mobile/src/config.ts` to Mac's LAN IP (`ipconfig getifaddr en0`)
- **Backend must bind to `0.0.0.0`**: use `--host 0.0.0.0` flag (already in `start.sh`) so physical devices can connect
- **Quickest start**: `./start.sh` from project root (kills old processes, starts backend + Expo)
