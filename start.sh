#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# Activate virtual environment
source "$ROOT/venv/bin/activate"

# Kill anything already on ports 8000 and 8081
EXISTING_8000=$(lsof -ti :8000 2>/dev/null) && [ -n "$EXISTING_8000" ] && echo "Killing existing process on port 8000..." && kill -9 $EXISTING_8000
EXISTING_8081=$(lsof -ti :8081 2>/dev/null) && [ -n "$EXISTING_8081" ] && echo "Killing existing process on port 8081..." && kill -9 $EXISTING_8081

# Start backend on port 8000
echo "Starting backend on port 8000..."
cd "$ROOT/backend"
"$ROOT/venv/bin/python" -m uvicorn main:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

# Wait briefly for backend to be ready
sleep 2

# Start mobile app (Expo)
echo "Starting Expo (mobile app)..."
cd "$ROOT/mobile"
npx expo start --port 8081 &
EXPO_PID=$!

echo ""
echo "Backend PID: $BACKEND_PID  |  Expo PID: $EXPO_PID"
echo "Scan the QR code with Expo Go on your phone."
echo "Physical device: set BACKEND_URL in mobile/src/config.ts to your Mac LAN IP first."
echo "  Run: ipconfig getifaddr en0"
echo ""
echo "Press Ctrl+C to stop both."

# Kill both on exit
trap "kill $BACKEND_PID $EXPO_PID 2>/dev/null; exit" INT TERM

wait
