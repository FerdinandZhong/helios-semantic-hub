#!/usr/bin/env python
"""Local web page: the Helios semantic model as a canvas, plus a question panel that streams the agent's MCP steps.

    .venv/bin/python scripts/semantic_ask_server.py [--port 8767]

Binds 127.0.0.1 only. The Mistral key is read from $MISTRAL_API_KEY or ~/tokens/mistral by helios_mcp_demo and never sent to the browser.
"""
import argparse
import asyncio
import json
import mimetypes
import os
import sys
from pathlib import Path

import uvicorn
from starlette.applications import Starlette
from starlette.responses import FileResponse, JSONResponse, Response, StreamingResponse
from starlette.routing import Route

sys.path.insert(0, str(Path(__file__).resolve().parent))
import helios_mcp_demo as demo  # noqa: E402

UI = demo.ROOT / "ui/semantic-ask"
_model_cache = {}
_tracer = None


def model_json():
    if "m" in _model_cache:
        return _model_cache["m"]
    from helios_cortex.artifacts import ArtifactStore
    from helios_cortex.ossie import SemanticModel
    from helios_cortex.settings import Settings
    cwd = os.getcwd()
    os.chdir(demo.RUN_DIR)  # helios.toml paths are relative to its folder
    try:
        art = ArtifactStore.from_settings(Settings.from_file(Path("helios.toml")))
        model = SemanticModel.load_published("manufacturing", art)
    finally:
        os.chdir(cwd)
    extra = {}  # source and confidence live in the HELIOS custom extension of the published metric
    for dm in model.doc.get("metrics", []):
        for ext in dm.get("custom_extensions", []):
            if ext.get("vendor_name") == "HELIOS":
                try:
                    extra[dm["name"]] = json.loads(ext.get("data") or "{}")
                except ValueError:
                    pass
    metrics = {}
    for m in model.metrics.values():
        x = extra.get(m.name, {})
        item = {"name": m.name, "description": m.description, "expression": m.expression, "datatype": m.datatype,
                "synonyms": m.synonyms, "dataset": m.dataset}
        if x.get("source"):
            item["source"] = x["source"]
        if isinstance(x.get("confidence"), (int, float)):
            item["confidence"] = x["confidence"]
        metrics.setdefault(m.dataset, []).append(item)
    out = {
        "name": "manufacturing",
        "datasets": [{"name": d.name, "source": d.source, "kind": d.kind, "description": d.description, "primary_key": d.primary_key,
                      "fields": [{"name": f.name, "label": f.label, "role": f.role, "datatype": f.datatype} for f in d.fields.values()],
                      "metrics": metrics.get(d.name, [])} for d in model.datasets.values()],
        "relationships": [{"name": r.name, "from": r.from_dataset, "to": r.to_dataset, "from_columns": r.from_columns,
                           "to_columns": r.to_columns} for r in model.relationships.values()],
        "has_key": demo.load_key() is not None,
    }
    _model_cache["m"] = out
    return out


def lang_of(request):
    return "en" if request.query_params.get("lang") == "en" else "zh"


async def api_model(request):
    try:  # the page translates UI text; the model's own descriptions are English data
        return JSONResponse({**model_json(), "presets": demo.PRESETS_BY_LANG[lang_of(request)]})
    except Exception as e:  # noqa: BLE001
        return JSONResponse({"error": type(e).__name__}, status_code=500)


def sse(obj):
    return f"data: {json.dumps(obj, ensure_ascii=False, default=str)}\n\n"


async def api_ask(request):
    global _tracer
    question = (request.query_params.get("question") or "").strip()[:500]
    allow_run = request.query_params.get("run") == "1"
    lang = lang_of(request)
    if not question:
        return JSONResponse({"error": "empty question"}, status_code=400)
    key = demo.load_key()

    async def stream():
        global _tracer
        if not key:
            yield sse({"type": "error", "code": "key_missing"})
            return
        os.environ["MISTRAL_API_KEY"] = key
        if _tracer is None:
            _tracer = demo.setup_tracing(key)[0]
        q: asyncio.Queue = asyncio.Queue()
        events = []

        def emit(e):
            events.append(e)
            q.put_nowait(e)

        async def run():
            try:
                res = await demo.ask(question, allow_run, _tracer, key, emit=emit, lang=lang)
                q.put_nowait({"type": "_done", "res": res})
            except BaseException as e:  # noqa: BLE001
                msg = str(e).replace(key, "***")
                code = "mcp_failed" if not any(x["type"] == "mcp_ready" for x in events) else "llm_failed"
                q.put_nowait({"type": "_fail", "code": code, "message": msg[:300] or type(e).__name__})

        task = asyncio.create_task(run())
        try:
            while True:
                e = await q.get()
                if e["type"] == "_fail":
                    yield sse({"type": "error", "code": e["code"], "detail": e["message"]})  # the page words the error in its language
                    return
                if e["type"] == "_done":
                    res = e["res"]
                    # SQL comes only from the compile_query tool result, never from model text.
                    comp = next((x["compiled"] for x in events if x["type"] == "tool_end" and x["tool"] == "compile_query" and x.get("compiled")), None)
                    if not comp:
                        yield sse({"type": "error", "code": "no_compile",
                                   "note": res.get("note")})
                        return
                    args = next((c["args"] for c in reversed(res["calls"]) if c["tool"] == "compile_query" and not c["error"]), {})
                    run_res = next((x["run"] for x in events if x["type"] == "tool_end" and x.get("run")), None)
                    yield sse({"type": "result", "compiled": comp, "args": args, "run": run_res, "run_requested": allow_run, "note": res.get("note")})
                    return
                yield sse(e)
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


async def static(request):
    rel = request.path_params.get("path") or "index.html"
    p = (UI / rel).resolve()
    if UI.resolve() not in p.parents or not p.is_file() or p.name.startswith("."):
        return Response("not found", status_code=404)
    return FileResponse(p, media_type=mimetypes.guess_type(p.name)[0], headers={"Cache-Control": "no-store"})


app = Starlette(routes=[Route("/api/model", api_model), Route("/api/ask", api_ask), Route("/", static), Route("/{path:path}", static)])


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=int(os.environ.get("CDSW_APP_PORT") or 8767))
    ap.add_argument("--host", default="127.0.0.1")  # Workbench needs 127.0.0.1 too; keep local-only
    a = ap.parse_args()
    print(f"semantic-ask on http://{a.host}:{a.port}", flush=True)
    uvicorn.run(app, host=a.host, port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
