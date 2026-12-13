"""AMP application task: serve the page on CDSW_APP_PORT (127.0.0.1, as Workbench requires)."""
import os
import subprocess
import sys
from pathlib import Path

# AMP tasks run as notebook cells, where __file__ is undefined: fall back to the project directory.
ROOT = (Path(__file__).resolve().parent.parent if "__file__" in globals()
        else Path(os.environ.get("CDSW_PROJECT_HOME", os.getcwd())).resolve())
port = os.environ.get("CDSW_APP_PORT") or os.environ.get("PORT") or "8767"
os.chdir(ROOT)
# subprocess, not os.execv: execv would replace the notebook kernel when this runs as a cell.
sys.exit(subprocess.call([sys.executable, "scripts/semantic_ask_server.py", "--host", "127.0.0.1", "--port", port]))
