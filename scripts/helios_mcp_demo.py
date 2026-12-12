#!/usr/bin/env python
"""Chinese- or English-language (--lang) agent demo: Mistral + Helios MCP server (stdio) -> compiled SQL, with tracing.

Run with .venv/bin/python (see README.md).
The Mistral key is read from $MISTRAL_API_KEY or ~/tokens/mistral into this process only and never printed or traced.
"""
import argparse
import asyncio
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import (BatchSpanProcessor, SimpleSpanProcessor,
                                            SpanExporter, SpanExportResult)

ROOT = Path(__file__).resolve().parent.parent
# REPLICA EDIT: paths relative to this project; Helios CLI comes from the project venv (.venv).
RUN_DIR = ROOT / "model"
HELIOS = ROOT / ".venv/bin/helios"
if not HELIOS.exists():  # AMP install uses the session's own site-packages: the CLI sits next to the interpreter
    HELIOS = Path(__import__("shutil").which("helios") or Path(sys.executable).parent / "helios")
TRACE_DIR = Path(os.environ.get("HUB_TRACE_DIR") or ROOT / "traces")  # gitignored; override to point at another writable folder
KEY_FILE = Path.home() / "tokens/mistral"
MODEL = "mistral-medium-latest"
URL = "https://api.mistral.ai/v1/chat/completions"
READ_TOOLS = {"search_semantics", "describe", "describe_model", "list_models", "compile_query"}
MAX_STEPS = 10

PRESETS = [
    "2024 年客户 29641 订购了多少件产品 954？",  # S1, expected 51
    "2024 年客户 29629 订购了多少件产品 954？",  # S2, expected 21
    "按产品类别统计销售收入是多少？",  # S6, expected 4 categories
]

PRESETS_EN = [
    "How many units of product 954 did customer 29641 order in 2024?",
    "How many units of product 954 did customer 29629 order in 2024?",
    "What is sales revenue by product category?",
]
PRESETS_BY_LANG = {"zh": PRESETS, "en": PRESETS_EN}

SYSTEM = """你是一个数据分析助手，通过 Helios MCP 工具在已发布的语义模型 manufacturing（公开示例数据 AdventureWorks，虚构制造企业）上回答业务问题。
规则：
1. 用户用中文提问，但 Helios 的搜索只支持英文/ASCII：search_semantics 的 question 参数必须由你先翻译成英文关键词（例如“订购数量 销售额”写成 "ordered quantity sales revenue"），不要传中文。
2. 先用 search_semantics / describe / describe_model / list_models 找到准确的指标名（metric）和 database.table.column 形式的字段名，原样复制，不得编造。
3. 然后调用 compile_query 生成 SQL。过滤条件写成 {"column": "main.表.列", "op": "=", "value": ...}；数值字段的 value 用 JSON 数字（不加引号）；日期用 ISO 字符串，例如“2024 年”用 BETWEEN ["2024-01-01", "2024-12-31 23:59:59"]。
4. 不要自己写 SQL。SQL 只能由 compile_query（或 run_query）返回。{run_rule}
5. 得到 SQL 后，用一两句中文说明你选了哪些指标、维度和过滤条件，然后结束。"""
SYSTEM_EN = """You are a data analysis assistant. You answer business questions with the Helios MCP tools, on the published semantic model `manufacturing` (the public AdventureWorks sample of a fictional manufacturer).
Rules:
1. The user asks in English. Helios search works on English/ASCII text, so pass the question or keywords to search_semantics directly.
2. First use search_semantics / describe / describe_model / list_models to find the exact metric names and the database.table.column field names. Copy them exactly. Never invent them.
3. Then call compile_query to produce the SQL. Write filters as {"column": "main.table.column", "op": "=", "value": ...}. Pass the value of a numeric column as a JSON number (no quotes). Pass dates as ISO strings, for example "2024" becomes BETWEEN ["2024-01-01", "2024-12-31 23:59:59"].
4. Do not write SQL yourself. SQL comes only from compile_query (or run_query). {run_rule}
5. After you have the SQL, say in one or two English sentences which metrics, dimensions and filters you chose, then stop."""
RUN_OFF_EN = "You have no run_query tool. Only compile the SQL. Do not execute it."
RUN_ON_EN = "After compile_query you may call run_query to execute the same request and report the result."
RUN_OFF = "你没有 run_query 工具，只需编译 SQL，不要执行。"
RUN_ON = "你可以在 compile_query 之后调用 run_query 执行同样的请求并报告结果。"


# ---------------------------------------------------------------- tracing
class JsonlExporter(SpanExporter):
    def __init__(self, path, scrub):
        self.f = open(path, "a", encoding="utf-8")
        self.scrub = scrub

    def export(self, spans):
        for s in spans:
            p = s.parent
            rec = {"name": s.name, "trace_id": f"{s.context.trace_id:032x}", "span_id": f"{s.context.span_id:016x}",
                   "parent_id": f"{p.span_id:016x}" if p else None, "start_ns": s.start_time, "end_ns": s.end_time,
                   "status": s.status.status_code.name,
                   "attributes": {k: self.scrub(v) for k, v in dict(s.attributes).items()}}
            self.f.write(json.dumps(rec, ensure_ascii=False, default=str) + "\n")
        self.f.flush()
        return SpanExportResult.SUCCESS


def setup_tracing(key):
    def scrub(v):
        return v.replace(key, "***") if isinstance(v, str) and key and key in v else v

    TRACE_DIR.mkdir(parents=True, exist_ok=True)
    path = TRACE_DIR / f"{datetime.now():%Y%m%d-%H%M%S}.jsonl"
    prov = TracerProvider(resource=Resource.create({"service.name": "helios-mcp-demo"}))
    prov.add_span_processor(SimpleSpanProcessor(JsonlExporter(path, scrub)))
    if os.environ.get("PHOENIX_COLLECTOR_ENDPOINT"):
        try:  # optional: degrade gracefully
            from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
            ep = os.environ["PHOENIX_COLLECTOR_ENDPOINT"].rstrip("/")
            prov.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=ep if ep.endswith("/v1/traces") else ep + "/v1/traces")))
        except Exception as e:
            print(f"[trace] Phoenix export disabled: {type(e).__name__}", file=sys.stderr)
    return prov.get_tracer("helios-mcp-demo"), prov, path, scrub


# ---------------------------------------------------------------- LLM
async def chat(client, key, messages, tools):
    body = {"model": MODEL, "messages": messages, "tools": tools, "tool_choice": "auto", "temperature": 0}
    for attempt in range(4):
        r = await client.post(URL, json=body, headers={"Authorization": f"Bearer {key}"})
        if r.status_code in (429, 500, 502, 503) and attempt < 3:
            await asyncio.sleep(2 * (attempt + 1))
            continue
        if r.status_code >= 400:
            raise RuntimeError(f"Mistral HTTP {r.status_code}: {r.text[:300].replace(key, '***')}")
        return r.json()


# ---------------------------------------------------------------- agent
async def ask(question, allow_run, tracer, key, verbose=True, emit=None, lang="zh"):
    # emit(event_dict) is optional: the web server uses it to stream steps. The CLI passes nothing.
    emit = emit or (lambda e: None)
    t0 = time.perf_counter()
    now = lambda: int((time.perf_counter() - t0) * 1000)
    full = os.environ.get("TRACE_CONTENT") == "full"
    params = StdioServerParameters(command=str(HELIOS), args=["--config", str(RUN_DIR / "helios.toml"), "mcp"])
    calls, sql_tool, run_res = [], None, None
    with tracer.start_as_current_span("question") as root:
        root.set_attribute("openinference.span.kind", "AGENT")
        root.set_attribute("input.value", question)
        root.set_attribute("app.lang", lang)
        root.set_attribute("llm.model_name", MODEL)
        async with stdio_client(params) as (r, w), ClientSession(r, w) as sess, httpx.AsyncClient(timeout=300) as client:
            await sess.initialize()
            served = [t.name for t in (await sess.list_tools()).tools]
            tools = [{"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.input_schema}}
                     for t in (await sess.list_tools()).tools if t.name in READ_TOOLS | ({"run_query"} if allow_run else set())]
            root.set_attribute("mcp.tools_served", json.dumps(served))
            en = lang == "en"
            system = (SYSTEM_EN if en else SYSTEM).replace("{run_rule}", (RUN_ON_EN if en else RUN_ON) if allow_run else (RUN_OFF_EN if en else RUN_OFF))
            messages = [{"role": "system", "content": system},
                        {"role": "user", "content": question}]
            final_text = ""
            emit({"type": "mcp_ready", "t": now(), "tools": served})
            for step in range(MAX_STEPS):
                llm_t = now()
                with tracer.start_as_current_span(f"llm.{step}") as sp:
                    sp.set_attribute("openinference.span.kind", "LLM")
                    sp.set_attribute("llm.model_name", MODEL)
                    if full:
                        sp.set_attribute("input.value", json.dumps(messages, ensure_ascii=False))
                    resp = await chat(client, key, messages, tools)
                    u = resp.get("usage", {})
                    for k, a in (("prompt_tokens", "prompt"), ("completion_tokens", "completion"), ("total_tokens", "total")):
                        if k in u:
                            sp.set_attribute(f"llm.token_count.{a}", u[k])
                    msg = resp["choices"][0]["message"]
                    sp.set_attribute("llm.tool_calls", len(msg.get("tool_calls") or []))
                    if full:
                        sp.set_attribute("output.value", json.dumps(msg, ensure_ascii=False))
                emit({"type": "llm", "step": step, "t": llm_t, "ms": now() - llm_t, "model": MODEL,
                      "prompt_tokens": u.get("prompt_tokens"), "completion_tokens": u.get("completion_tokens"),
                      "total_tokens": u.get("total_tokens"), "tool_calls": len(msg.get("tool_calls") or [])})
                messages.append({k: v for k, v in msg.items() if v is not None})
                if not msg.get("tool_calls"):
                    final_text = msg.get("content") or ""
                    break
                for tc in msg["tool_calls"]:
                    name, raw = tc["function"]["name"], tc["function"]["arguments"]
                    args = json.loads(raw) if isinstance(raw, str) else raw
                    tool_t = now()
                    emit({"type": "tool_start", "id": tc["id"], "tool": name, "args": args, "t": tool_t})
                    with tracer.start_as_current_span(f"tool.{name}") as sp:
                        sp.set_attribute("openinference.span.kind", "TOOL")
                        sp.set_attribute("tool.name", name)
                        sp.set_attribute("input.value", json.dumps(args, ensure_ascii=False))
                        if name not in tools_names(tools):
                            text, err = json.dumps({"error": "tool_not_offered"}), True
                        else:
                            res = await sess.call_tool(name, args)
                            text, err = res.content[0].text if res.content else "", bool(res.is_error)
                        sp.set_attribute("tool.is_error", err)
                        sp.set_attribute("output.size_chars", len(text))
                        data = None
                        try:
                            data = json.loads(text)
                        except Exception:
                            pass
                        if name in ("compile_query", "run_query") and not err and isinstance(data, dict) and "sql" in data:
                            sp.set_attribute("db.statement", data["sql"])
                            if name == "run_query":
                                sp.set_attribute("output.rows", json.dumps(data.get("rows"), default=str)[:2000])
                        if full:
                            sp.set_attribute("output.value", text[:20000])
                    calls.append({"tool": name, "args": args, "error": err})
                    emit({"type": "tool_end", "id": tc["id"], "tool": name, "t": tool_t, "ms": now() - tool_t, "error": err,
                          "output_chars": len(text), "compiled": data if (name == "compile_query" and not err and isinstance(data, dict) and "sql" in data) else None,
                          "run": data if (name == "run_query" and not err and isinstance(data, dict) and "sql" in data) else None})
                    if not err and isinstance(data, dict) and "sql" in data:
                        if name == "compile_query" or sql_tool is None:
                            sql_tool = data
                        if name == "run_query":
                            run_res = data
                    # the model sees a trimmed copy; the SQL printed later comes from `data`, not from the model
                    messages.append({"role": "tool", "name": name, "tool_call_id": tc["id"], "content": text[:12000]})
            else:
                final_text = "(Reached the step limit without finishing.)" if en else "(达到最大步数，未结束)"
            root.set_attribute("tool_sequence", json.dumps([c["tool"] for c in calls]))
            if sql_tool:
                root.set_attribute("output.value", sql_tool["sql"])
    return {"question": question, "calls": calls, "compiled": sql_tool, "run": run_res, "note": final_text}


def tools_names(tools):
    return {t["function"]["name"] for t in tools}


RENDER = {
    "zh": dict(q="问题：", calls="调用的工具（按顺序）：", err="  [错误]", nosql="未得到编译出的 SQL。模型说明：", hit="命中的指标/维度：",
               m="  指标：", d="  维度：", f="  过滤：", sql="编译出的 SQL（原样取自工具返回）：",
               run=lambda r: f"执行结果（run_query，--allow-run）：列 {r['columns']}，行 {r['rows'][:20]}",
               note="模型说明（大模型文字，仅供参考）：", guard="说明：SQL 由 Helios 编译器生成，不是由大模型编写。"),
    "en": dict(q="Question: ", calls="Tools called (in order):", err="  [error]", nosql="No SQL was compiled. Model comment:", hit="Matched metrics/dimensions:",
               m="  Metrics: ", d="  Dimensions: ", f="  Filters: ", sql="Compiled SQL (taken as is from the tool result):",
               run=lambda r: f"Result (run_query, --allow-run): columns {r['columns']}, rows {r['rows'][:20]}",
               note="Model comment (text from the large model, for reference only): ", guard="Note: the SQL is generated by the Helios compiler. A large model did not write it."),
}


def render(res, lang="zh"):
    L = RENDER[lang]
    out = [f"{L['q']}{res['question']}", "", L["calls"]]
    for i, c in enumerate(res["calls"], 1):
        out.append(f"  {i}. {c['tool']}{L['err'] if c['error'] else ''}  {json.dumps(c['args'], ensure_ascii=False)[:160]}")
    comp = res["compiled"]
    if not comp:
        out += ["", L["nosql"], res["note"]]
        return "\n".join(out)
    compile_args = next((c["args"] for c in reversed(res["calls"]) if c["tool"] in ("compile_query", "run_query") and not c["error"]), {})
    out += ["", L["hit"]]
    out.append(f"{L['m']}{', '.join(compile_args.get('metrics', [])) or '-'}")
    out.append(f"{L['d']}{', '.join(compile_args.get('dimensions', [])) or '-'}")
    out.append(L["f"] + (json.dumps(compile_args.get("filters", []), ensure_ascii=False) if compile_args.get("filters") else "-"))
    out += ["", L["sql"], comp["sql"]]
    if res["run"]:
        out += ["", L["run"](res["run"])]
    if res["note"]:
        out += ["", f"{L['note']}{res['note']}"]
    out += ["", L["guard"]]
    return "\n".join(out)


def load_key():
    # REPLICA EDIT: MISTRAL_API_KEY environment variable first, then ~/tokens/mistral. Never printed.
    env = os.environ.get("MISTRAL_API_KEY", "").strip()
    if env:
        return env
    if not KEY_FILE.exists():
        return None
    return KEY_FILE.read_text().strip()


async def main_async(args):
    key = load_key()
    if not key:
        print(f"{'SKIP' if args.self_test else '错误'}: 缺少密钥文件 {KEY_FILE}", file=sys.stderr)
        return 0 if args.self_test else 2
    os.environ["MISTRAL_API_KEY"] = key
    tracer, prov, path, _ = setup_tracing(key)
    presets = PRESETS_BY_LANG[args.lang]
    qs = [args.question] if args.question else [presets[args.preset - 1]]
    if args.self_test:
        qs, args.allow_run = [presets[0]], True
    code = 0
    for q in qs:
        res = await ask(q, args.allow_run, tracer, key, lang=args.lang)
        text = render(res, args.lang)
        print(text)
        if args.self_test:
            comp = res["compiled"]
            assert comp and res["run"], "no SQL/run result"
            assert comp["sql"] in text, "printed SQL differs from tool SQL"
            rows = res["run"]["rows"]  # the model may add the filter columns as dimensions, so check the metric value only
            assert len(rows) == 1 and rows[0][-1] == 51, f"expected one row ending in 51, got {rows}"
            print("\nSELF-TEST OK: 51, SQL printed equals tool SQL")
    prov.shutdown()
    print(f"\n[trace] {path}")
    return code


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--question")
    g.add_argument("--preset", type=int, choices=[1, 2, 3], default=1)
    ap.add_argument("--lang", choices=["zh", "en"], default="zh", help="language of the system prompt, presets and output")
    ap.add_argument("--allow-run", action="store_true", help="also offer run_query and show rows")
    ap.add_argument("--self-test", action="store_true", help="preset 1 with --allow-run; assert 51")
    a = ap.parse_args()
    sys.exit(asyncio.run(main_async(a)))


if __name__ == "__main__":
    main()
