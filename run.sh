#!/usr/bin/env bash
# Usage: ./run.sh [--port N]   (default 8767, binds 127.0.0.1). Key: $MISTRAL_API_KEY or ~/tokens/mistral.
cd "$(dirname "$0")"
[ -x .venv/bin/python ] || { echo "Run ./setup.sh first" >&2; exit 1; }
echo "Open http://127.0.0.1:${PORT:-8767}  (or the port you pass)"
exec .venv/bin/python scripts/semantic_ask_server.py "$@"
