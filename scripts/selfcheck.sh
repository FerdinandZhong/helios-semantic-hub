#!/usr/bin/env bash
# Usage: scripts/selfcheck.sh [PORT]  Starts the server, checks / and /api/model, stops it. No LLM call.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=${1:-8799}
.venv/bin/python scripts/semantic_ask_server.py --port "$PORT" >/dev/null 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)" = 200 ] && break
  kill -0 $PID 2>/dev/null || { echo "FAIL: server exited" >&2; exit 1; }
  sleep 1
done
curl -s "http://127.0.0.1:$PORT/api/model" | .venv/bin/python -c '
import json, sys
m = json.load(sys.stdin)
assert len(m["datasets"]) == 25, len(m["datasets"])
assert len(m["relationships"]) == 26, len(m["relationships"])
assert "has_key" in m
print("selfcheck PASS: 25 datasets, 26 relationships, has_key =", m["has_key"])'
