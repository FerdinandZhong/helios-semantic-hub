# Model store provenance

Published, immutable Helios revision of the model `manufacturing` (revision `f193434e...a583`, 25 datasets, 26 relationships, 28 metrics).
Built on 2026-12-03 with Helios 0.3.0 from the public AdventureWorks sample (a fictional manufacturer, MIT-licensed sample data).
Proposed by Helios's LLM step, then reviewed and published by an AI agent (`demo-reviewer-agent`), not by a human or business reviewer.

Kept: `helios.toml`, `warehouse.duckdb` (for `run_query`), `inputs/glossary.json` (read by the demo `file` catalog plugin),
`helios-data/models/manufacturing/{published,revisions,active}`, `helios-data/state/registry.db`.
Left out: run logs, proposals, stage outputs, traces, caches. Helios treats a published revision as read-only: do not edit it.
