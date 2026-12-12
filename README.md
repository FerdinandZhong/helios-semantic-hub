# Helios Semantic Hub

Semantic builder for structured data, by Cloudera Applied AI. The page shows a published Helios semantic model as a canvas (25 tables, 26 relationships, 28 metrics) and an Ask box.

In the Ask box, an LLM (Mistral) only picks the metric and filters through the Helios MCP server. **The Helios compiler writes the SQL from the Ossie metric definitions, not the LLM.** The SQL can run on a bundled DuckDB file.

All data is synthetic: the public AdventureWorks sample database (a fictional manufacturer). No customer data. The page binds to 127.0.0.1 only.

## Quick start

```
./setup.sh      # creates .venv, installs pinned packages and Helios 0.3.0 (needs Python 3.11-3.13 and network)
./run.sh        # http://127.0.0.1:8767  (./run.sh --port N to change)
```

Browsing the model needs no key. To use Ask, set `MISTRAL_API_KEY` (or put the key in `~/tokens/mistral`) before `./run.sh`. The key stays in the server process; it is never sent to the page or written to traces.

Other commands: `make smoke` (loads the model, no LLM call), `make selfcheck` (starts a server and checks it), `scripts/leak_scan.sh`.

## Deploy as a Cloudera AI (CML) Workbench AMP

1. In Workbench choose New Project > AMPs, then paste this repository's git URL.
2. Launch the project. It runs three tasks: install dependencies (`amp/install.py`), smoke test (`amp/smoke_test.py`), and start the application `helios-semantic-hub` (`amp/start_app.py`, 2 CPU / 4 GB, no GPU, port from `CDSW_APP_PORT`, bound to 127.0.0.1).
3. Optional: set the environment variable `MISTRAL_API_KEY` for live Ask questions. Without it the model pages work and the Ask box says no key is configured.
4. The application writes traces to `traces/` in the project (override with `HUB_TRACE_DIR`).

## Preset questions

| Preset | Question | Expected |
|---|---|---|
| 1 | How many units of product 954 did customer 29641 order in 2024? | 51 |
| 2 | How many units of product 954 did customer 29629 order in 2024? | 21 |
| 3 | What is sales revenue by product category? | 4 categories |

URL switches: `?lang=zh`, `?preset=N&autorun=1`, `&run=1` (also run the SQL), `&trace=1`, `&select=<table>`. The LLM can phrase a metric differently between runs, so check the SQL result.

## Layout

```
amp/                             AMP tasks: install.py, smoke_test.py, start_app.py
.project-metadata.yaml           AMP manifest
scripts/semantic_ask_server.py   web server (Starlette/uvicorn)
scripts/helios_mcp_demo.py       agent loop: Mistral + Helios MCP, SQL compile, tracing
scripts/helios_file_glossary/    small Helios catalog plugin (file glossary)
scripts/selfcheck.sh, leak_scan.sh
ui/semantic-ask/                 page, built bundle, sources
model/                           published model store + DuckDB warehouse (synthetic)
```

`model/` is a Helios working folder (`helios.toml`, one published immutable revision, `PROVENANCE.md`). The model was proposed by Helios's LLM step and reviewed and published by an AI agent, not by a human or business reviewer.

`make rebuild-ui` rebuilds `ui/semantic-ask/canvas.js` (Node 18+, network). The built bundle is committed, so no Node is needed to run.

## Helios installation

Helios 0.3.0 is installed from PyPI, not vendored (see `NOTICE.md`). Fallback: `HELIOS_SRC=/path/to/helios-checkout ./setup.sh` (checkout at commit `e6758df`).

## Status (2026-12-12)

- AMP manifest written and smoke-tested locally from a clean copy (Python 3.13, macOS).
- NOT yet run on a Workbench. The pins come from a Python 3.12 environment; Python 3.11 (the Workbench runtime) is untested here.
- Not yet published to GitHub.

## 简体中文

Helios Semantic Hub 是 Cloudera Applied AI 的结构化数据语义构建器示例。页面把已发布的 Helios 语义模型画成画布（25 张表、26 条关系、28 个指标），并提供“提问”框：大模型只负责选择指标，SQL 由 Helios 编译器根据 Ossie 指标定义生成，不是大模型写的。所有数据均为合成/公开示例数据（虚构制造企业 AdventureWorks）。

快速开始：`./setup.sh && ./run.sh`，浏览器打开 http://127.0.0.1:8767（加 `?lang=zh` 显示中文）。查看模型无需密钥；使用“提问”需设置环境变量 `MISTRAL_API_KEY`。AMP 部署：在 Workbench 选择 New Project > AMPs，粘贴 git 地址即可。目前状态：清单已写好并在本机测试，尚未在 Workbench 上实际运行。
