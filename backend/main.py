"""
FastAPI backend for Combined AI Agent.
All API routes wired here.
"""

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from openai import AsyncOpenAI

from agent import StreamingAgent
from memory.manager import MemoryManager
from conversation import save_and_summarize
from database.db import get_db  # initialises DB on import
import services.notes as notes_svc
import services.tasks as tasks_svc
import services.calendar as cal_svc
import services.websites as web_svc

# Load .env from project root or backend dir
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# App state
# ---------------------------------------------------------------------------

openai_client: AsyncOpenAI | None = None
memory_manager: MemoryManager | None = None
agent: StreamingAgent | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global openai_client, memory_manager, agent
    api_key = os.getenv("DASHSCOPE_API_KEY")
    if not api_key:
        raise RuntimeError("DASHSCOPE_API_KEY not set. Add it to CombinedAgent/.env")
    logger.info(f"Using DASHSCOPE_API_KEY: {api_key[:8]}...{api_key[-4:]}")
    DASHSCOPE_BASE_URL = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
    openai_client = AsyncOpenAI(api_key=api_key, base_url=DASHSCOPE_BASE_URL)

    # Also create a sync client for memory (strong memory / RAG use sync OpenAI)
    from openai import OpenAI
    sync_client = OpenAI(api_key=api_key, base_url=DASHSCOPE_BASE_URL)
    memory_manager = MemoryManager(sync_client)
    agent = StreamingAgent(openai_client, memory_manager)

    # Ensure DB schema exists
    get_db()
    logger.info("Combined AI Agent initialized.")
    yield
    logger.info("Combined AI Agent shutting down.")


app = FastAPI(title="Combined AI Agent API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class ChatStreamRequest(BaseModel):
    message: str
    session_id: str = "default"


class EndConversationResponse(BaseModel):
    status: str
    conversation_count: int


class NoteCreate(BaseModel):
    title: str = "Untitled"
    content: str = ""
    tags: List[str] = []


class NoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None
    pinned: Optional[bool] = None


class TaskCreate(BaseModel):
    content: str


class TaskUpdate(BaseModel):
    content: Optional[str] = None
    completed: Optional[bool] = None


class EventCreate(BaseModel):
    title: str
    description: str = ""
    start_date: str
    end_date: Optional[str] = None
    all_day: bool = True


class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    all_day: Optional[bool] = None


class WebsiteCreate(BaseModel):
    title: str
    url: str
    description: str = ""
    tags: List[str] = []


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "message_count": memory_manager.message_count() if memory_manager else 0}


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------

@app.post("/chat/stream")
async def chat_stream(req: ChatStreamRequest):
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    logger.info(f"[session={req.session_id}] User: {req.message[:100]}")

    # Add to short-term memory immediately so context window is up to date
    memory_manager.add_user_message(req.message)

    # Run memory sub-agent in background — does not block streaming.
    # Its result (memory context) will be injected on the NEXT message.
    async def _run_subagent():
        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, memory_manager.process_user_message, req.message)
        except Exception as e:
            logger.warning(f"Memory sub-agent failed: {e}")

    asyncio.create_task(_run_subagent())

    async def event_stream():
        async for chunk in agent.stream_reply(req.message):
            yield chunk

    return StreamingResponse(event_stream(), media_type="text/event-stream")


def _run_end_of_session(messages: list, api_key: str, strong_memory):
    """Background task: summarise, save to disk, extract + consolidate memory."""
    from openai import OpenAI
    sync_client = OpenAI(api_key=api_key, base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1")
    try:
        save_and_summarize(messages, sync_client, strong_memory=strong_memory)
        logger.info("Background end-of-session pipeline complete.")
    except Exception as e:
        logger.error(f"Background end-of-session pipeline failed: {e}")


@app.post("/chat/end", response_model=EndConversationResponse)
async def chat_end(background_tasks: BackgroundTasks):
    messages = memory_manager.get_all_messages()
    count = len(messages)

    memory_manager.clear_session()
    logger.info(f"Session cleared ({count} messages). End-of-session pipeline queued.")

    if count > 0:
        background_tasks.add_task(
            _run_end_of_session,
            messages,
            os.getenv("DASHSCOPE_API_KEY"),
            memory_manager.strong,
        )

    return EndConversationResponse(status="ok", conversation_count=count)


# ---------------------------------------------------------------------------
# Notes
# ---------------------------------------------------------------------------

@app.get("/notes")
async def list_notes(q: Optional[str] = None):
    return notes_svc.get_all_notes(q)


@app.post("/notes", status_code=201)
async def create_note(body: NoteCreate):
    return notes_svc.create_note(body.model_dump())


@app.put("/notes/{note_id}")
async def update_note(note_id: str, body: NoteUpdate):
    result = notes_svc.update_note(note_id, body.model_dump(exclude_none=True))
    if result is None:
        raise HTTPException(status_code=404, detail="Note not found")
    return result


@app.delete("/notes/{note_id}", status_code=204)
async def delete_note(note_id: str):
    if not notes_svc.delete_note(note_id):
        raise HTTPException(status_code=404, detail="Note not found")


# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------

@app.get("/tasks")
async def list_tasks():
    return tasks_svc.get_all_tasks()


@app.post("/tasks", status_code=201)
async def create_task(body: TaskCreate):
    return tasks_svc.create_task(body.model_dump())


@app.put("/tasks/{task_id}")
async def update_task(task_id: str, body: TaskUpdate):
    result = tasks_svc.update_task(task_id, body.model_dump(exclude_none=True))
    if result is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return result


@app.delete("/tasks/{task_id}", status_code=204)
async def delete_task(task_id: str):
    if not tasks_svc.delete_task(task_id):
        raise HTTPException(status_code=404, detail="Task not found")


# ---------------------------------------------------------------------------
# Calendar
# ---------------------------------------------------------------------------

@app.get("/calendar")
async def list_events(upcoming: Optional[int] = None):
    return cal_svc.get_all_events(upcoming_days=upcoming)


@app.post("/calendar", status_code=201)
async def create_event(body: EventCreate):
    return cal_svc.create_event(body.model_dump())


@app.put("/calendar/{event_id}")
async def update_event(event_id: str, body: EventUpdate):
    result = cal_svc.update_event(event_id, body.model_dump(exclude_none=True))
    if result is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return result


@app.delete("/calendar/{event_id}", status_code=204)
async def delete_event(event_id: str):
    if not cal_svc.delete_event(event_id):
        raise HTTPException(status_code=404, detail="Event not found")


# ---------------------------------------------------------------------------
# Websites
# ---------------------------------------------------------------------------

@app.get("/websites")
async def list_websites():
    return web_svc.get_all_websites()


@app.post("/websites", status_code=201)
async def create_website(body: WebsiteCreate):
    return web_svc.create_website(body.model_dump())


@app.delete("/websites/{website_id}", status_code=204)
async def delete_website(website_id: str):
    if not web_svc.delete_website(website_id):
        raise HTTPException(status_code=404, detail="Website not found")
