#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# Activate virtual environment
source "$ROOT/venv/bin/activate"

# Kill anything already on port 8001
EXISTING=$(lsof -ti :8001 2>/dev/null) && [ -n "$EXISTING" ] && echo "Killing existing process on port 8001..." && kill -9 $EXISTING

# Start backend
cd "$ROOT/backend"
"$ROOT/venv/bin/python" -m uvicorn main:app --reload --port 8001 &
BACKEND_PID=$!

# Start frontend
cd "$ROOT/frontend"
npm run dev &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID  |  Frontend PID: $FRONTEND_PID"
echo "Press Ctrl+C to stop both."

# Kill both on exit
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM

wait
