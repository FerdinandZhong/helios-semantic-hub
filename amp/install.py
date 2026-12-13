"""AMP task / local installer: pinned dependencies + Helios 0.3.0 into the current interpreter (no venv).

On Cloudera Workbench this installs into the session's Python. Off Cloudera, run it inside a venv
(setup.sh does that for you). Optional: HELIOS_SRC=/path/to/helios-checkout installs Helios from source instead of PyPI.
"""
import os
import subprocess
import sys
from pathlib import Path

# AMP tasks run as notebook cells, where __file__ is undefined: fall back to the project directory.
ROOT = (Path(__file__).resolve().parent.parent if "__file__" in globals()
        else Path(os.environ.get("CDSW_PROJECT_HOME", os.getcwd())).resolve())
HELIOS = ["helios-model", "helios-semantic", "helios-cortex", "helios-mcp", "helios-serve"]


def pip(*args):
    subprocess.run([sys.executable, "-m", "pip", "install", *args], check=True, cwd=ROOT)


assert (3, 11) <= sys.version_info < (3, 14), f"need Python 3.11-3.13, got {sys.version_info[:2]}"
pip("--upgrade", "pip")
pip("-r", "requirements.txt")
src = os.environ.get("HELIOS_SRC")
if src:
    for p in HELIOS:
        pip("--no-deps", f"{src}/packages/{p}")
else:
    pip("--no-deps", *[f"{p}==0.3.0" for p in HELIOS])
pip("--no-deps", "scripts/helios_file_glossary")  # demo catalog plugin (file glossary)
print("install OK")
