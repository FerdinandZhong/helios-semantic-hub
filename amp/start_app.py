"""AMP application task: serve the page on CDSW_APP_PORT (127.0.0.1, as Workbench requires)."""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
port = os.environ.get("CDSW_APP_PORT") or os.environ.get("PORT") or "8767"
os.chdir(ROOT)
os.execv(sys.executable, [sys.executable, "scripts/semantic_ask_server.py", "--host", "127.0.0.1", "--port", port])
