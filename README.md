# Combined AI Agent

A unified web application merging **AI_Agent1** (conversational AI with 3-tier memory) and **AIManageNew** (productivity manager) into one coherent product.

## Stack

- **Frontend**: React 18 + TypeScript + Vite + Zustand
- **Backend**: Python FastAPI + SQLite (FTS5) + ChromaDB
- **AI**: Alibaba Qwen via DashScope — `qwen-max` (chat streaming, summarisation) + `qwen-turbo` (memory sub-agent, auto-extraction, fact extraction) + `text-embedding-v3` (RAG embeddings)

## Features

- **Chat** — SSE streaming, voice input (Web Speech API), voice output toggle, end-of-session summarisation
- **Memory** — 3-tier: short-term (session window), strong (personal facts → JSON), RAG (user-saved notes → ChromaDB); orchestrated by an autonomous **memory sub-agent** (ReAct loop)
- **Auto-extraction** — dates/events/notes/URLs extracted from chat and auto-saved to SQLite
- **Notes** — full-text search (FTS5), create/edit/delete, pinning
- **Tasks** — checkbox-based task list, create/complete/delete
- **Calendar** — event list grouped by month, create/edit/delete
- **Websites** — bookmark grid with favicons, auto-saved from chat

## Quick start

```bash
# 1. Add your DashScope key (at project root, same level as backend/ and frontend/)
echo "DASHSCOPE_API_KEY=sk-..." > .env

# 2. Install Python dependencies
pip3 install -r backend/requirements.txt

# 3. Start backend (run from backend/ dir — absolute imports require it)
cd backend
python3 -m uvicorn main:app --reload --port 8000

# 4. Install & start frontend (separate terminal)
cd ../frontend
npm install
npm run dev
# Open http://localhost:5173
```

## Project structure

```
./                            # project root
├── .env                      # DASHSCOPE_API_KEY (create manually)
├── backend/
│   ├── main.py              # FastAPI — all 17 routes
│   ├── agent.py             # qwen-max SSE streaming + qwen-turbo auto-extraction
│   ├── conversation.py      # End-of-session pipeline (summarise, consolidate)
│   ├── requirements.txt
│   ├── memory/
│   │   ├── manager.py           # Thin adapter — delegates to sub-agent
│   │   ├── memory_subagent.py   # ReAct loop (qwen-turbo) — save/retrieve decisions
│   │   ├── short_term.py        # Session window (first 3 + last 10 messages)
│   │   ├── strong_memory.py     # Personal facts → data/strong_memory.json
│   │   └── rag_memory.py        # User-saved notes → ChromaDB
│   ├── services/            # SQLite CRUD (notes, tasks, calendar, websites)
│   ├── database/            # db.py — schema init (WAL mode, FTS5)
│   └── utils/               # context_builder.py
├── frontend/
│   └── src/
│       ├── App.tsx           # 5-view root (Chat, Notes, Tasks, Calendar, Websites)
│       ├── components/       # View components (Chat has voice input/output)
│       ├── hooks/            # useChat, useNotes, useTasks, useCalendar, useWebsites
│       ├── store/            # Zustand stores (one per domain)
│       ├── api/              # Typed fetch client
│       └── types/            # TypeScript interfaces
└── data/                     # Auto-created: db, conversations, notes, chroma
```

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
