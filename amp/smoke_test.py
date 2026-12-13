"""AMP prepare step: load the bundled model store, check its size, prove the page starts with no Mistral key.

Never calls Mistral: the key is removed from the environment and the key file is pointed at a missing path.
"""
import os
import sys
import tempfile
from pathlib import Path

# AMP tasks run as notebook cells, where __file__ is undefined: fall back to the project directory.
ROOT = (Path(__file__).resolve().parent.parent if "__file__" in globals()
        else Path(os.environ.get("CDSW_PROJECT_HOME", os.getcwd())).resolve())
sys.path.insert(0, str(ROOT / "scripts"))
os.environ.pop("MISTRAL_API_KEY", None)
os.environ.setdefault("HUB_TRACE_DIR", tempfile.mkdtemp(prefix="hub-trace-"))

import helios_mcp_demo as demo  # noqa: E402

demo.KEY_FILE = Path(tempfile.gettempdir()) / "no-such-key-file"
import semantic_ask_server as srv  # noqa: E402
from starlette.testclient import TestClient  # noqa: E402

m = srv.model_json()
assert len(m["datasets"]) == 25, len(m["datasets"])
assert len(m["relationships"]) == 26, len(m["relationships"])
assert m["has_key"] is False
c = TestClient(srv.app)
assert c.get("/").status_code == 200
assert c.get("/api/model").status_code == 200
r = c.get("/api/ask", params={"question": "test"})  # no key: must report key_missing, not call anything
assert r.status_code == 200 and '"key_missing"' in r.text, r.text[:200]
print(f"smoke test PASS: {len(m['datasets'])} datasets, {len(m['relationships'])} relationships, starts without a key, Ask reports key_missing")
