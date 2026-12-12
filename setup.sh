#!/usr/bin/env bash
# Create .venv and run amp/install.py in it (pinned dependencies + Helios 0.3.0 from PyPI; HELIOS_SRC=... for a local checkout).
set -euo pipefail
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
"$PY" -c 'import sys; assert (3,11) <= sys.version_info < (3,14), "need Python 3.11-3.13 (tested 3.12.12), got %d.%d" % sys.version_info[:2]'
[ -d .venv ] || "$PY" -m venv .venv
.venv/bin/python amp/install.py
.venv/bin/helios --help >/dev/null && echo "setup OK. Next: ./run.sh"
