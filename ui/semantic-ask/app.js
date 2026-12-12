// Page logic of semantic-ask: model fetch, canvas wiring, the question stream (SSE), result, trace drawer.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const params = new URLSearchParams(location.search);
  const {T, lang} = window.I18N;   // all visible strings live in i18n.js
  window.I18N.applyShell();
  const gloss = tool => T('gloss_' + tool) === 'gloss_' + tool ? '' : T('gloss_' + tool);
  const ICON = {
    search_semantics: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
    describe: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>',
    describe_model: '<rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M10 7h3v10h1"/>',
    list_models: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    compile_query: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
    run_query: '<path d="M7 4l13 8-13 8z"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ICON.describe}</svg>`;
  const role = r => T('role_' + r) === 'role_' + r ? r : T('role_' + r);
  const kindName = k => T('kind_' + k) === 'kind_' + k ? k : T('kind_' + k);
  const canvasLabels = () => ({graph: T('graphLabel'), zoomIn: T('zoomIn'), zoomOut: T('zoomOut'), fitView: T('fitView'), controls: T('controls'),
    badgeFact: T('badgeFact'), badgeJoin: T('badgeJoin'), pk: T('pk'), kind: kindName, meta: (k, nf, nm) => T('tableMeta', kindName(k), nf, nm)});
  const sec = ms => ms == null ? '' : ms < 950 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
  const bare = name => String(name).replace(/^main\./, '');

  let model, canvas, byName = {}, adj = [];
  const state = {open: new Set(), selected: '', path: null, focus: '', fitKey: 0, es: null, events: [], result: null, question: ''};

  // ---------------------------------------------------------------- metric definition card
  const srcName = k => T('src_' + k) === 'src_' + k ? k : T('src_' + k);
  const findMetric = name => { for (const d of model.datasets) { const m = d.metrics.find(x => x.name === name); if (m) return m; } return null; };
  let mxSeq = 0;

  // Rows are omitted when the model does not carry the value. `home` adds the clickable home-table row.
  function metricCard(m, home) {
    const ds = byName[bare(m.dataset || '')], row = (k, v) => `<div class="r"><span>${k}</span><div>${v}</div></div>`;
    const tokens = new Set(String(m.expression || '').match(/[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?/g) || []);
    const used = f => ds && (tokens.has(ds.name + '.' + f.name) || tokens.has(f.name));
    let contrast = '';
    if (ds) {
      const fs = [...ds.fields.filter(used), ...ds.fields.filter(f => !used(f))], shown = fs.slice(0, Math.max(3, fs.filter(used).length + 2));
      contrast = `<div class="sa-mx-vs"><b>${T('vsTitle')}</b><span class="t mono">${esc(ds.name)}</span>
        <ul>${shown.map(f => `<li class="${used(f) ? 'used' : ''}"><span class="mono">${esc(f.name)}</span><span class="k">${esc(f.datatype)}${used(f) ? T('used') : ''}</span></li>`).join('')}</ul>
        ${fs.length > shown.length ? `<span class="more">${T('more', fs.length - shown.length)}</span>` : ''}
        <p>${T('vsClose')}</p></div>`;
    }
    const syn = (m.synonyms || []).length ? row(T('rowSyn'), m.synonyms.map(x => `<span class="sa-syn">${esc(x)}</span>`).join('')) : '';
    const src = m.source ? row(T('rowSrc'), `${esc(srcName(m.source))} <small class="mono" title="${esc(T('rawValue'))}">${esc(m.source)}</small>${typeof m.confidence === 'number' ? T('confidence', m.confidence) : ''}${m.source === 'query_history' ? `<small class="dn">${T('standIn')}</small>` : ''}`)
      : typeof m.confidence === 'number' ? row(T('rowConf'), m.confidence) : '';
    return `<div class="sa-mx-card">
      ${row(T('rowName'), `<span class="mono">${esc(m.name)}</span>`)}${syn}
      ${m.description ? row(T('rowDesc'), esc(m.description)) : ''}
      ${m.expression ? row(T('rowExpr'), `<code>${esc(m.expression)}</code>`) : ''}
      ${home && ds ? row(T('rowHome'), `<button type="button" class="sa-link mono" data-focus="${esc(ds.name)}" title="${esc(T('locate', ds.name))}">${esc(ds.name)}</button>`) : ''}
      ${src}${contrast}</div>`;
  }

  // One expandable unit: a header button (chip or row) plus the card. `kind` = 'chip' | 'row'.
  function metricItem(m, kind, home, open) {
    const id = 'mx' + (++mxSeq);
    return `<div class="sa-mx ${kind}${open ? ' open' : ''}"><button type="button" class="sa-mx-h${kind === 'chip' ? ' sa-c metric' : ''}" aria-expanded="${!!open}" aria-controls="${id}">
      <span class="nm">${esc(m.name)}</span>${kind === 'row' && m.description ? `<span class="sub">${esc(m.description)}</span>` : ''}<span class="chev" aria-hidden="true"></span></button>
      <div class="sa-mx-p" id="${id}"${open ? '' : ' inert'}><div>${metricCard(m, home)}</div></div></div>`;
  }

  document.addEventListener('click', e => {
    const h = e.target.closest('.sa-mx-h');
    if (h) {
      const box = h.closest('.sa-mx'), o = box.classList.toggle('open');
      h.setAttribute('aria-expanded', o); box.querySelector('.sa-mx-p').toggleAttribute('inert', !o); return;
    }
    const f = e.target.closest('.sa-mx [data-focus]');
    if (f) focusTable(f.dataset.focus);
  });

  // ---------------------------------------------------------------- canvas
  const drawProps = () => ({model, labels: canvasLabels(), open: state.open, selected: state.selected, path: state.path, focus: state.focus, fitKey: state.fitKey, onSelect: select});
  const redraw = (fit) => { if (fit) state.fitKey++; canvas.update(drawProps()); };

  function select(name) {
    if (state.selected === name && state.open.has(name)) { state.open.delete(name); } else { state.open.add(name); }
    state.selected = name; state.focus = '';
    redraw(false); inspector(name);
  }

  function focusTable(n) { state.open.add(n); state.selected = n; state.focus = n; redraw(true); inspector(n); }

  function inspector(name, expandFirst) {
    const box = $('inspector');
    if (!name) { box.hidden = true; return; }
    const t = byName[name];
    const joins = adj.filter(r => r.from === name || r.to === name);
    box.hidden = false;
    box.innerHTML = `<header><div><h3>${esc(t.name)}</h3><div style="margin-top:4px"><span class="sa-tag${t.kind === 'fact' ? '' : ' grey'}">${esc(kindName(t.kind))}</span></div></div><button class="x" type="button" aria-label="${esc(T('close'))}">×</button></header>
      <p>${esc(t.description)}</p>
      <h4>${T('primaryKey')}</h4><p class="mono">${esc(t.primary_key.join(', ') || '—')}</p>
      ${t.metrics.length ? `<h4>${T('metricsN', t.metrics.length)}</h4>${t.metrics.map((m, i) => metricItem(m, 'row', false, expandFirst && i === 0)).join('')}` : ''}
      ${joins.length ? `<h4>${T('joinsN', joins.length)}</h4><ul>${joins.map(r => { const o = r.from === name ? r.to : r.from; return `<li><button type="button" data-go="${esc(o)}">${r.from === name ? '→' : '←'} ${esc(o)}</button><span class="k mono">${esc(r.from_columns.join(','))}</span></li>`; }).join('')}</ul>` : ''}
      <details class="fields"><summary>${T('fieldsN', t.fields.length)}</summary><ul>${t.fields.map(f => `<li><span class="mono">${esc(f.name)}</span><span class="k">${esc(role(f.role))} · ${esc(f.datatype)}</span></li>`).join('')}</ul></details>`;
    box.querySelector('.x').onclick = () => { state.selected = ''; box.hidden = true; redraw(false); };
    box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { state.open.add(b.dataset.go); state.selected = b.dataset.go; state.focus = b.dataset.go; redraw(true); inspector(b.dataset.go); });
  }

  // The compile result names the fact table and the joined tables; the lines used are found inside that set.
  function pathFrom(compiled) {
    const fact = bare(compiled.dataset), tables = new Set((compiled.joins || []).map(bare));
    const inSet = new Set([fact, ...tables]), edges = new Set(), seen = new Set([fact]), queue = [fact];
    while (queue.length) {
      const cur = queue.shift();
      for (const r of adj) {
        const other = r.from === cur ? r.to : r.to === cur ? r.from : null;
        if (other && inSet.has(other) && !seen.has(other)) { seen.add(other); queue.push(other); edges.add(r.from + '>' + r.to); }
      }
    }
    return {fact, tables, edges};
  }

  function setPath(path) {
    state.path = path; state.focus = '';
    const bar = $('pathbar');
    if (path) {
      bar.hidden = false;
      bar.innerHTML = `<span>${T('pathBar', esc(path.fact), path.tables.size, path.edges.size)}</span><button type="button">${T('clearHl')}</button>`;
      bar.querySelector('button').onclick = () => { setPath(null); redraw(true); };
    } else bar.hidden = true;
  }

  // ---------------------------------------------------------------- question panel
  function emptyBody() {
    $('body').innerHTML = `<div class="sa-empty"><strong>${T('emptyTitle')}</strong>
      <span>${T('emptyText')}</span>
      <div class="sa-flow"><span class="s">${icon('search_semantics').replace('<svg', '<svg width="13" height="13"')}${T('gloss_search_semantics')}</span><span class="arrow">→</span>
      <span class="s">${icon('describe').replace('<svg', '<svg width="13" height="13"')}${T('gloss_describe')}</span><span class="arrow">→</span>
      <span class="s">${icon('compile_query').replace('<svg', '<svg width="13" height="13"')}${T('gloss_compile_query')}</span></div></div>`;
  }

  function argSummary(tool, a) {
    if (tool === 'search_semantics') return a.question || a.query || '';
    if (tool === 'describe') return [].concat(a.name || a.names || a.target || Object.values(a)[0] || '').join(', ');
    if (tool === 'compile_query' || tool === 'run_query') {
      const m = (a.metrics || []).join(', '), d = (a.dimensions || []).length, f = (a.filters || []).length;
      return `${m || '—'}${d ? T('dimsN', d) : ''}${f ? T('filtersN', f) : ''}`;
    }
    const v = Object.values(a || {}); return v.length ? v.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(', ') : T('noArgs');
  }

  function stepRow(e) {
    const li = document.createElement('li');
    li.id = 'step-' + e.id; li.className = 'sa-step running' + (e.tool === 'compile_query' ? ' compile' : '');
    li.innerHTML = `<button type="button" aria-expanded="false"><span class="ic">${icon(e.tool)}</span>
      <span class="t"><b>${esc(e.tool)}</b><i>${esc(gloss(e.tool))}</i><small>${esc(argSummary(e.tool, e.args || {}))}</small></span>
      <span class="d">${T('running')}</span><span class="caret"></span></button><pre>${esc(JSON.stringify(e.args, null, 2))}</pre>`;
    li.querySelector('button').onclick = () => { const o = li.classList.toggle('open'); li.querySelector('button').setAttribute('aria-expanded', o); };
    return li;
  }

  function thinking(on) {
    let t = $('think');
    if (!on) { t && t.remove(); return; }
    if (!t) { t = document.createElement('div'); t.id = 'think'; t.className = 'sa-think'; t.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><span>' + T('thinking') + '</span>'; }
    $('steps-wrap').appendChild(t);
  }

  function handle(e) {
    state.events.push(e);
    if (e.type === 'tool_start') {
      thinking(false); $('steps').appendChild(stepRow(e)); thinking(true);
      $('step-count').textContent = T('stepsN', $('steps').children.length);
    } else if (e.type === 'tool_end') {
      const li = $('step-' + e.id);
      if (li) { li.classList.remove('running'); li.classList.toggle('err', !!e.error); li.querySelector('.d').textContent = (e.error ? T('errPrefix') : '') + sec(e.ms); }
    } else if (e.type === 'llm' && !e.tool_calls) thinking(false);
    else if (e.type === 'result') finish(e);
    else if (e.type === 'error') fail(e);
    const b = $('body'); if (e.type === 'tool_start') b.scrollTop = b.scrollHeight;
  }

  function fail(e) {
    thinking(false); closeStream(); setBusy(false);
    const wrap = $('steps-wrap');
    if (!state.events.some(x => x.type === 'tool_start') && $('stepbox')) $('stepbox').remove();
    const known = ['key_missing', 'mcp_failed', 'llm_failed', 'no_compile'].includes(e.code);
    const msg = e.code && known ? T('err_' + e.code) + (e.detail ? ' ' + e.detail : '') : e.message;
    const d = document.createElement('div'); d.className = 'sa-err';
    d.innerHTML = `<b>${esc(known ? T('errT_' + e.code) : T('errT_x'))}</b>${esc(msg)}${e.note ? `<div style="margin-top:6px;color:#6b4a4c">${T('modelNote')}${esc(e.note)}</div>` : ''}`;
    wrap.appendChild(d);
    if (state.events.some(x => x.type === 'tool_start')) wrap.appendChild(traceLink());
    if (params.get('trace') === '1') openDrawer();
  }

  function traceLink() {
    const p = document.createElement('p'); p.style.marginTop = '8px';
    p.innerHTML = '<button type="button" class="sa-linkbtn">' + T('traceLink') + '</button>';
    p.querySelector('button').onclick = openDrawer; return p;
  }

  function highlightSql(sql) {
    const KW = 'SELECT|FROM|INNER JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|JOIN|ON|WHERE|GROUP BY|ORDER BY|LIMIT|AND|OR|AS|BETWEEN|IN|NOT|NULL|DESC|ASC|HAVING|DISTINCT|CASE|WHEN|THEN|ELSE|END|IS|LIKE|COUNT|SUM|AVG|MIN|MAX';
    const re = new RegExp(`('(?:[^']|'')*')|(\\b\\d+(?:\\.\\d+)?\\b)|\\b(${KW})\\b|\\b([A-Za-z_][A-Za-z0-9_]*)(?=\\()|\\b([A-Za-z_][A-Za-z0-9_]*\\.[A-Za-z_][A-Za-z0-9_.]*)\\b`, 'gi');
    let out = '', last = 0, m;
    while ((m = re.exec(sql))) {
      out += esc(sql.slice(last, m.index));
      const cls = m[1] ? 'str' : m[2] ? 'num' : m[3] ? 'kw' : m[4] ? 'fn' : 'tbl';
      const tok = esc(m[0]);
      out += (cls === 'fn' && /^(COUNT|SUM|AVG|MIN|MAX)$/i.test(m[0])) ? `<span class="fn">${tok}</span>` : `<span class="${cls}">${tok}</span>`;
      last = re.lastIndex;
    }
    return out + esc(sql.slice(last));
  }

  function chipFor(name, kind) {
    const owner = kind === 'metric' ? model.datasets.find(d => d.metrics.some(m => m.name === name))?.name
      : (byName[String(name).split('.').slice(-2)[0]] ? String(name).split('.').slice(-2)[0] : '');
    const tag = owner ? 'button type="button"' : 'span';
    return `<${tag} class="sa-c ${kind}" ${owner ? `data-focus="${esc(owner)}" title="${esc(T('locate', owner))}"` : ''}>${esc(kind === 'metric' ? name : bare(name))}</${owner ? 'button' : 'span'}>`;
  }

  function finish(e) {
    thinking(false); closeStream(); setBusy(false);
    state.result = e;
    const total = state.events.filter(x => x.type === 'tool_end').reduce((a, x) => a + x.ms, 0);
    $('stepbox').open = false; $('step-count').textContent += T('toolTime', sec(total));
    const c = e.compiled, a = e.args || {};
    const filters = (a.filters || []).map(f => `${bare(f.column)} ${f.op} ${Array.isArray(f.value) ? f.value.join(' ~ ') : f.value}`);
    const wrap = $('steps-wrap');
    const res = document.createElement('div'); res.style.display = 'contents';
    const group = (label, items, kind) => items.length ? `<div class="sa-chipgroup"><span>${label}</span><div class="sa-chips">${items.map((x, i) => kind === 'filter' ? `<span class="sa-c filter">${esc(x)}</span>` : kind === 'metric' && findMetric(x) ? metricItem(findMetric(x), 'chip', true, params.get('metric') === '1' && i === 0) : chipFor(x, kind)).join('')}</div></div>` : '';
    let rows = '';
    if (e.run) {
      rows = `<div><p class="sa-label">${T('rowsTitle')} <span class="sa-count">${T('rowsCount', e.run.rows.length)}</span></p><div class="sa-rows"><table><thead><tr>${e.run.columns.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${e.run.rows.slice(0, 50).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    } else if (e.run_requested) rows = `<p class="sa-note-run">${T('runNoRows')}</p>`;
    res.innerHTML = `<div><p class="sa-label">${T('matched')}</p>${group(T('gMetric'), a.metrics || [], 'metric')}${group(T('gDim'), a.dimensions || [], 'dim')}${group(T('gFilter'), filters, 'filter')}${!(a.metrics || []).length && !(a.dimensions || []).length ? `<span class="pf-muted">${T('none')}</span>` : ''}</div>
      <div><p class="sa-label">${T('sqlTitle')} <span class="sa-count">${esc(c.dialect || 'duckdb')}</span></p>
        <div class="sa-sql"><header><span>${T('sqlHead')}</span><button type="button" id="copy">${T('copy')}</button></header><pre id="sql">${highlightSql(c.sql)}</pre></div></div>
      <div class="sa-guard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5L16 9.5"/></svg><span>${T('guard')}</span></div>
      ${rows}`;
    wrap.appendChild(res); wrap.appendChild(traceLink());
    res.querySelectorAll('.sa-c[data-focus]').forEach(b => b.onclick = () => focusTable(b.dataset.focus));
    $('copy').onclick = async () => {
      try { await navigator.clipboard.writeText(c.sql); } catch (_) { const r = document.createRange(); r.selectNodeContents($('sql')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); }
      $('copy').textContent = T('copied'); setTimeout(() => { const b = $('copy'); if (b) b.textContent = T('copy'); }, 1500);
    };
    setPath(pathFrom(c)); state.selected = ''; $('inspector').hidden = true; redraw(true);
    $('body').scrollTop = 0;
    if (params.get('trace') === '1') openDrawer();
  }

  function grow() { const q = $('q'); q.style.height = 'auto'; q.style.height = q.scrollHeight + 'px'; }
  function setBusy(b) { $('go').disabled = b; $('go').textContent = b ? T('busy') : T('go'); document.querySelectorAll('.sa-preset').forEach(x => x.disabled = b); }
  function closeStream() { if (state.es) { state.es.close(); state.es = null; } }

  function ask(question) {
    question = question.trim(); if (!question) { $('q').focus(); return; }
    closeStream(); state.events = []; state.result = null; state.question = question; state.runReq = $('run').checked;
    setPath(null); redraw(true);
    $('body').innerHTML = `<div id="steps-wrap" style="display:contents"><details class="sa-stepbox" id="stepbox" open><summary class="sa-label"><span class="chev"></span>${T('stepsTitle')} <span class="sa-count" id="step-count">${T('stepsN', 0)}</span></summary><ol class="sa-steps" id="steps"></ol></details></div>`;
    thinking(true); setBusy(true);
    const es = state.es = new EventSource('/api/ask?' + new URLSearchParams({question, run: $('run').checked ? '1' : '0', lang}));
    es.onmessage = m => { try { handle(JSON.parse(m.data)); } catch (err) { fail({code: 'x', message: T('errParse')}); } };
    es.onerror = () => { if (state.es) fail({code: 'x', message: T('errConn')}); };
  }

  // ---------------------------------------------------------------- trace drawer
  function openDrawer() {
    const ev = state.events, llm = ev.filter(e => e.type === 'llm');
    const tools = {};
    ev.filter(e => e.type === 'tool_start').forEach(e => tools[e.id] = {start: e, end: ev.find(x => x.type === 'tool_end' && x.id === e.id)});
    const spans = [];
    llm.forEach(e => spans.push({kind: 'llm', name: `llm.${e.step}`, label: T('trLlmLabel'), t: e.t, ms: e.ms, sub: `${e.prompt_tokens ?? '?'} → ${e.completion_tokens ?? '?'} tokens${e.tool_calls ? T('trReq', e.tool_calls) : T('trFinal')}`, detail: e}));
    Object.values(tools).forEach(({start, end}) => spans.push({kind: 'tool', name: start.tool, label: gloss(start.tool), t: start.t, ms: end ? end.ms : null, err: end && end.error, sub: argSummary(start.tool, start.args), detail: {arguments: start.args, output_chars: end && end.output_chars}}));
    spans.sort((a, b) => a.t - b.t);
    const total = Math.max(1, ...spans.map(s => s.t + (s.ms || 0))), llmMs = llm.reduce((a, e) => a + e.ms, 0), toolMs = Object.values(tools).reduce((a, x) => a + (x.end ? x.end.ms : 0), 0);
    const tok = llm.reduce((a, e) => a + (e.total_tokens || 0), 0);
    const pct = v => (v / total * 100).toFixed(2);
    const row = (s, root) => `<div class="sa-span"><div class="l"><b><span class="sa-kind ${s.kind}">${s.kind === 'llm' ? 'LLM' : s.kind === 'root' ? T('kQuestion') : T('kTool')}</span>${esc(s.name)}</b><small>${esc(s.label)}${s.sub ? ' · ' + esc(s.sub) : ''}</small></div>
      <div><div class="sa-bar"><i class="${s.err ? 'err' : s.kind}" style="left:${pct(s.t)}%;width:${Math.max(0.6, pct(s.ms || 0))}%"></i><em style="left:calc(${Math.min(92, +pct(s.t) + +pct(s.ms || 0))}% + 5px)">${sec(s.ms)}</em></div></div>
      ${s.detail ? `<details><summary>${T('trDetail')}</summary><pre>${esc(JSON.stringify(s.detail, null, 2))}</pre></details>` : ''}</div>`;
    const d = $('drawer');
    d.innerHTML = `<header><div><h2>${T('trTitle')}</h2><p>${esc(state.question)}</p></div><button class="x" type="button" aria-label="${esc(T('close'))}">×</button></header>
      <div class="sa-sum"><div><span>${T('trTotal')}</span><b>${sec(total)}</b></div><div><span>${T('trLlm')}</span><b>${T('times', llm.length, sec(llmMs))}</b></div><div><span>${T('trTool')}</span><b>${T('times', Object.keys(tools).length, sec(toolMs))}</b></div><div><span>${T('trTokens')}</span><b>${tok.toLocaleString()}</b></div></div>
      <div class="sa-tl"><div class="sa-tl-axis"><span>${T('trStep')}</span><span><span>0</span><span>${sec(Math.round(total / 2))}</span><span>${sec(total)}</span></span></div>
      ${row({kind: 'root', name: 'question', label: T('trWhole'), t: 0, ms: total, sub: '', detail: null}, true)}${spans.map(s => row(s)).join('')}
      <p class="pf-muted" style="margin-top:14px;line-height:1.6">${T('trNote')}</p></div>`;
    $('scrim').hidden = false; d.hidden = false;
    d.querySelector('.x').onclick = closeDrawer; $('scrim').onclick = closeDrawer;
  }
  function closeDrawer() { $('drawer').hidden = true; $('scrim').hidden = true; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

  // ---------------------------------------------------------------- start
  async function init() {
    emptyBody();
    let data;
    try {
      const r = await fetch('/api/model?lang=' + lang); data = await r.json();
      if (!r.ok) throw new Error(data.error);
    } catch (err) {
      $('counts').textContent = T('modelFail') + (err.message || '');
      $('canvas').innerHTML = `<div class="sa-err" style="margin:16px">${T('modelFailBox')}</div>`;
      return;
    }
    model = data; model.datasets.forEach(t => byName[t.name] = t);
    const seen = new Set(); adj = model.relationships.filter(r => { const k = r.from + '>' + r.to; return !seen.has(k) && seen.add(k); });
    const nm = model.datasets.reduce((a, d) => a + d.metrics.length, 0), nf = model.datasets.filter(d => d.kind === 'fact').length;
    $('counts').textContent = T('counts', model.datasets.length, nf, model.relationships.length, nm);
    $('presets').innerHTML = model.presets.map((q, i) => `<button type="button" class="sa-preset" data-i="${i}"><span class="n">${i + 1}</span><span>${esc(q)}</span></button>`).join('');
    document.querySelectorAll('.sa-preset').forEach(b => b.onclick = () => {
      const q = model.presets[+b.dataset.i]; $('q').value = q; grow();
      document.querySelectorAll('.sa-preset').forEach(x => x.classList.toggle('on', x === b)); ask(q);
    });
    $('q').addEventListener('input', () => { grow(); document.querySelectorAll('.sa-preset').forEach(x => x.classList.remove('on')); });
    $('q').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask($('q').value); });
    $('go').onclick = () => ask($('q').value);
    $('fold').onclick = () => { state.open = new Set(); state.selected = ''; $('inspector').hidden = true; redraw(false); };
    canvas = window.SemanticCanvas.mount($('canvas'), drawProps());
    // URL switches for demos and screenshots: ?preset=1&autorun=1&run=1&trace=1&select=Sales_Customer&q=...
    if (params.get('run') === '1') $('run').checked = true;
    const p = +params.get('preset');
    if (p >= 1 && p <= model.presets.length) {
      $('q').value = model.presets[p - 1]; grow(); document.querySelectorAll('.sa-preset')[p - 1].classList.add('on');
      if (params.get('autorun') === '1') ask(model.presets[p - 1]);
    } else if (params.get('q')) { $('q').value = params.get('q'); grow(); if (params.get('autorun') === '1') ask(params.get('q')); }
    const sel = params.get('select');
    if (sel && byName[sel]) { state.open.add(sel); state.selected = sel; redraw(false); inspector(sel, params.get('metric') === '1'); if (params.get('metric') === '1') $('inspector').scrollTop = 120; }
  }
  init();
})();
