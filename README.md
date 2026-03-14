# Combined AI Agent

A unified AI productivity app with a **React Native (Expo) mobile frontend** and a Python FastAPI backend.

## Stack

- **Mobile**: React Native 0.81.5 (Expo SDK 54) + TypeScript + Zustand + React Navigation v6
- **Web frontend** (legacy): React 18 + TypeScript + Vite + Zustand
- **Backend**: Python FastAPI + SQLite (FTS5) + ChromaDB
- **AI**: Alibaba Qwen via DashScope — `qwen-max` (chat streaming, summarisation) + `qwen-turbo` (memory sub-agent, auto-extraction, fact extraction) + `text-embedding-v3` (RAG embeddings)

## Features

- **Chat** — SSE streaming, voice input (Web Speech API), voice output toggle, end-of-session summarisation
- **Terminal tool** — agent can run shell commands on the host Mac and stream output blocks back to the UI
- **Web search + fetch** — agent searches Google (falls back to DuckDuckGo) and fetches full page content; results shown as collapsible blocks in chat
- **Memory** — 3-tier: short-term (session window), strong (personal facts → JSON), RAG (user-saved notes → ChromaDB); orchestrated by an autonomous **memory sub-agent** (ReAct loop)
- **Auto-extraction** — dates/events/notes/URLs extracted from chat and auto-saved to SQLite
- **Notes** — full-text search (FTS5), create/edit/delete, pinning
- **Tasks** — checkbox-based task list, create/complete/delete
- **Calendar** — event list grouped by month, create/edit/delete
- **Websites** — bookmark grid with favicons, auto-saved from chat

## Quick start

```bash
# 1. Add your DashScope key (at project root)
echo "DASHSCOPE_API_KEY=sk-..." > .env

# 2. Install Python dependencies
pip3 install -r backend/requirements.txt

# 3. Start backend (--host 0.0.0.0 required for physical device access)
cd backend
python3 -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 4. Install & start mobile app (separate terminal)
cd ../mobile
npm install
npx expo start
# Scan QR code with Expo Go app on your phone
# For physical device: set BACKEND_URL in mobile/src/config.ts to your Mac's LAN IP
#   e.g. export const BACKEND_URL = 'http://192.168.x.x:8000'
#   Run: ipconfig getifaddr en0   to find your IP

# OR: use start.sh to do steps 3+4 automatically
cd ..
./start.sh

# 5. (Optional) Legacy web frontend
cd ../frontend
npm install
npm run dev   # http://localhost:5173
```

## Project structure

```
./                            # project root
├── .env                      # DASHSCOPE_API_KEY (create manually)
├── backend/
│   ├── main.py              # FastAPI — all 17 routes
│   ├── agent.py             # qwen-max SSE streaming + tool-call loop (terminal, web) + qwen-turbo auto-extraction
│   ├── conversation.py      # End-of-session pipeline (summarise, consolidate)
│   ├── requirements.txt
│   ├── memory/
│   │   ├── manager.py           # Thin adapter — delegates to sub-agent
│   │   ├── memory_subagent.py   # ReAct loop (qwen-turbo) — save/retrieve decisions
│   │   ├── short_term.py        # Session window (first 3 + last 10 messages)
│   │   ├── strong_memory.py     # Personal facts → data/strong_memory.json
│   │   └── rag_memory.py        # User-saved notes → ChromaDB
│   ├── services/            # notes.py, tasks.py, calendar.py, websites.py (SQLite CRUD)
│   │                        # terminal.py (shell exec), web_fetch.py (search + fetch)
│   ├── database/            # db.py — schema init (WAL mode, FTS5)
│   └── utils/               # context_builder.py
├── mobile/                   # React Native (Expo) — PRIMARY client
│   ├── App.tsx               # NavigationContainer + bottom tab navigator (5 tabs)
│   ├── app.json              # Expo config, mic/speech permissions
│   └── src/
│       ├── config.ts         # BACKEND_URL — change to LAN IP for physical device
│       ├── theme.ts          # Dark palette + spacing constants
│       ├── types/            # TypeScript interfaces (same as web)
│       ├── api/              # Typed fetch client using BACKEND_URL
│       ├── store/            # Zustand stores (chat, notes, tasks, calendar, websites)
│       ├── hooks/            # useChat (react-native-sse + expo-speech), useNotes, etc.
│       └── screens/          # ChatScreen, NotesScreen, TasksScreen, CalendarScreen, WebsitesScreen
├── frontend/                 # Legacy React/Vite web app (unchanged)
│   └── src/
│       ├── App.tsx
│       ├── components/
│       ├── hooks/
│       ├── store/
│       ├── api/
│       └── types/
└── data/                     # Auto-created: db, conversations, notes, chroma
```

## Agent tools

`agent.py` runs a **tool-calling loop** (up to 10 rounds per turn). On the first round it keyword-matches the user message to bias tool selection; subsequent rounds use `tool_choice="auto"`.

| Tool | Description |
|------|-------------|
| `run_terminal_command` | Execute any shell command on the host Mac; output streamed as `terminal_block` SSE events |
| `web_search` | Google search (DuckDuckGo fallback) → numbered result list |
| `fetch_webpage` | Fetch and clean full text from a URL → readable content |

SSE event types emitted by the backend:

| Event type | Payload |
|------------|---------|
| `chunk` | `{ text }` — streamed assistant text |
| `terminal_block` | `{ cmd, output, exit_code }` |
| `web_fetch` | `{ url, title, error }` |
| `done` | end of turn |
| `error` | `{ message }` |

## Memory sub-agent

Rather than a fixed coordinator that calls every memory component unconditionally, `memory_subagent.py` runs an autonomous **ReAct loop** with `qwen-turbo`. On each user message the LLM reasons about which tools to call (zero or more times) then stops:

| Tool | Triggers when |
|------|---------------|
| `save_to_rag` | User explicitly wants something saved/remembered/logged |
| `extract_personal_facts` | User reveals personal info (name, job, family, preferences…) |
| `retrieve_rag_notes` | Relevant saved notes may exist |
| `retrieve_personal_facts` | Personal context may help the assistant answer |

This means casual questions incur only retrieval calls, and the sub-agent can call multiple tools in a single turn when needed (e.g. save + retrieve simultaneously).

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/chat/stream` | SSE streaming chat |
| POST | `/chat/end` | End session — summarise, consolidate memory |
| GET/POST | `/notes` | List / create notes |
| PUT/DELETE | `/notes/{id}` | Update / delete note |
| GET/POST | `/tasks` | List / create tasks |
| PUT/DELETE | `/tasks/{id}` | Update / delete task |
| GET/POST | `/calendar` | List / create events |
| PUT/DELETE | `/calendar/{id}` | Update / delete event |
| GET/POST | `/websites` | List / add bookmarks |
| DELETE | `/websites/{id}` | Delete bookmark |
