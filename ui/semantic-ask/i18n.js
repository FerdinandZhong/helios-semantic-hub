// All user-visible strings of semantic-ask, Chinese (default) and English, in one place.
// Language: ?lang=zh|en, else the last choice (localStorage), else zh. Values are strings with {0} slots or functions.
(function () {
  'use strict';
  const zh = {
    pageTitle: '语义模型 · 快速提问', htmlLang: 'zh-CN',
    navAria: '导航', stepsAria: '步骤', statusLocal: '本机演示', navMain: '语义模型', navSub: '快速提问',
    railNote: '数据来源：AdventureWorks 公开示例，虚构制造企业。', crumbLayer: '语义层', langAria: '语言',
    subtitle: '用中文提问，智能体通过 MCP 工具读取语义模型，由 Helios 编译出 SQL。',
    chip: '公开示例数据 · Helios 0.3.0', chipTitle: 'Helios 发布的 manufacturing 模型',
    canvasAria: '语义模型画布', loading: '正在读取模型…', legendAria: '图例',
    kind_fact: '事实表', kind_dimension: '维度表', kind_bridge: '桥接表', fold: '全部折叠',
    askAria: '快速提问', askTitle: '快速提问', askHint: '点一个示例，或输入自己的问题',
    placeholder: '例如：按产品类别统计销售收入是多少？', qAria: '问题', runTitle: '默认只编译 SQL，不执行', runLabel: '同时执行（演示用）',
    go: '提问', busy: '运行中…', notesSummary: '关于这个演示',
    noteTranslate: 'Helios 的检索只支持英文，所以智能体会先把问题翻译成英文关键词。',
    noteAI: '这个语义模型由 AI 智能体审阅，仅用于演示，不是人工或业务审阅。',
    noteData: '数据是 AdventureWorks 公开示例（虚构制造企业），不是客户数据。',
    next: '下一步：这条 SQL 交给 SQL 成本评估与拦截模块，通过后才执行。', drawerAria: '调用追踪',
    counts: (n, nf, r, m) => `${n} 张表（${nf} 张事实表）· ${r} 条关系 · ${m} 个指标。点击表查看字段与指标。`,
    modelFail: '读取模型失败：', modelFailBox: '无法读取语义模型。请确认已从仓库根目录用 .venv-helios030 启动服务。',
    // canvas
    graphLabel: '表关系图', zoomIn: '放大', zoomOut: '缩小', fitView: '适应视图', controls: '画布控制',
    badgeFact: '事实表', badgeJoin: '关联', pk: '主键',
    tableMeta: (kind, nf, nm) => `${kind} · ${nf} 字段${nm ? ` · ${nm} 指标` : ''}`,
    // metric card
    src_query_history: '查询历史', src_derived: '由已有字段推导', rowName: '指标名', rowSyn: '同义词', rowDesc: '模型中的说明',
    rowExpr: '计算口径', rowHome: '所在表', rowSrc: '来源', rowConf: '置信度', rawValue: '模型中的原始值',
    confidence: v => ` · 置信度 ${v}`, standIn: '（演示用的代用查询文件）',
    vsTitle: '数据库表里只有列', used: ' · 公式用到', more: n => `… 另有 ${n} 列`,
    vsClose: '指标不在数据库表里，它是语义模型中经过审查的定义。', locate: n => `在画布上定位 ${n}`,
    // inspector
    close: '关闭', role_identifier: '标识', role_dimension: '维度', role_measure: '度量', role_time: '时间', role_attribute: '属性',
    primaryKey: '主键', metricsN: n => `指标（${n}）`, joinsN: n => `关联（${n}）`, fieldsN: n => `字段（${n}）`,
    pathBar: (fact, nt, ne) => `编译路径：事实表 <b>${fact}</b>${nt ? ` + ${nt} 张关联表、${ne} 条关系` : '，无需关联'}`, clearHl: '清除高亮',
    // empty + steps
    emptyTitle: '还没有提问',
    emptyText: '选一个示例或输入问题。智能体会在右侧逐步显示它调用了哪些 MCP 工具，最后给出 Helios 编译的 SQL，并在左侧画布上标出用到的表和关系。',
    gloss_search_semantics: '检索语义', gloss_describe: '查看定义', gloss_describe_model: '查看模型概览', gloss_list_models: '列出模型',
    gloss_compile_query: '编译 SQL', gloss_run_query: '执行查询（演示）',
    dimsN: n => ` · ${n} 个维度`, filtersN: n => ` · ${n} 个过滤`, noArgs: '无参数',
    running: '进行中', errPrefix: '出错 · ', stepsN: n => `${n} 步`, toolTime: t => ` · 工具耗时 ${t}`,
    thinking: '模型正在思考下一步…', stepsTitle: '智能体的步骤',
    // errors
    errT_key_missing: '缺少密钥', errT_mcp_failed: 'MCP 服务失败', errT_llm_failed: '大模型调用失败', errT_no_compile: '没有得到 SQL', errT_x: '出错了',
    err_key_missing: '未配置 Mistral 密钥，无法调用大模型。请设置环境变量 MISTRAL_API_KEY（或放置 ~/tokens/mistral）后重试；语义模型页面不受影响。',
    err_mcp_failed: 'MCP 服务（helios mcp）启动或连接失败。', err_llm_failed: '调用大模型失败。',
    err_no_compile: '模型没有调用 compile_query，因此没有可展示的 SQL。可以换个问法再试。',
    errParse: '无法解析服务端消息。', errConn: '与本地服务的连接中断。请确认 semantic_ask_server.py 仍在运行。',
    modelNote: '模型说明（大模型文字，仅供参考）：', traceLink: '查看调用追踪 ›',
    // result
    matched: '命中的语义', gMetric: '指标', gDim: '维度', gFilter: '过滤', none: '无',
    rowsTitle: '执行结果', rowsCount: n => `run_query · 演示用 · ${n} 行`,
    runNoRows: '已勾选“同时执行”，但模型没有调用 run_query，所以没有结果行。',
    sqlTitle: '编译出的 SQL', sqlHead: 'compile_query 返回，原样展示', copy: '复制', copied: '已复制',
    guard: 'SQL 由 Helios 编译器生成，不是由大模型编写。',
    // trace drawer
    trTitle: '调用追踪', trTotal: '总耗时', trLlm: '模型调用', trTool: '工具调用', trTokens: 'Token 合计',
    times: (n, t) => `${n} 次 · ${t}`, trStep: '步骤', trWhole: '整个提问', kQuestion: '问题', kTool: '工具', trLlmLabel: '模型调用',
    trDetail: '参数与详情', trReq: n => ` · 请求 ${n} 个工具`, trFinal: ' · 给出最终说明',
    trNote: '这些是智能体脚本记录的 OpenTelemetry 跨度（span）：模型调用与工具调用，不含 Helios 服务端内部跨度。默认不记录提示词与工具返回正文。'
  };
  const en = {
    pageTitle: 'Semantic model · Quick ask', htmlLang: 'en',
    navAria: 'Navigation', stepsAria: 'Steps', statusLocal: 'Local demo', navMain: 'Semantic model', navSub: 'Quick ask',
    railNote: 'Data source: the public AdventureWorks sample of a fictional manufacturer.', crumbLayer: 'Semantic layer', langAria: 'Language',
    subtitle: 'Ask in English. The agent reads the semantic model through MCP tools. Helios compiles the SQL.',
    chip: 'Public sample data · Helios 0.3.0', chipTitle: 'The manufacturing model published by Helios',
    canvasAria: 'Semantic model canvas', loading: 'Reading the model…', legendAria: 'Legend',
    kind_fact: 'Fact table', kind_dimension: 'Dimension table', kind_bridge: 'Bridge table', fold: 'Fold all',
    askAria: 'Quick ask', askTitle: 'Quick ask', askHint: 'Pick an example, or type your own question',
    placeholder: 'e.g. What is sales revenue by product category?', qAria: 'Question', runTitle: 'By default the SQL is compiled, not executed', runLabel: 'Also execute (demo only)',
    go: 'Ask', busy: 'Running…', notesSummary: 'About this demo',
    noteTranslate: '',
    noteAI: 'An AI agent reviewed this semantic model. It is for demo use only. It is not a human or business review.',
    noteData: 'The data is the public AdventureWorks sample (a fictional manufacturer). It is not customer data.',
    next: 'Next step: this SQL goes to the SQL cost evaluation and interception module. It runs only after it passes.', drawerAria: 'Call trace',
    counts: (n, nf, r, m) => `${n} tables (${nf} fact) · ${r} relationships · ${m} metrics. Click a table to see its fields and metrics.`,
    modelFail: 'Could not read the model: ', modelFailBox: 'Could not read the semantic model. Check that the server was started from the repository root with .venv-helios030.',
    graphLabel: 'Table relationship graph', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitView: 'Fit view', controls: 'Canvas controls',
    badgeFact: 'Fact table', badgeJoin: 'Joined', pk: 'Key',
    tableMeta: (kind, nf, nm) => `${kind} · ${nf} ${nf === 1 ? 'field' : 'fields'}${nm ? ` · ${nm} ${nm === 1 ? 'metric' : 'metrics'}` : ''}`,
    src_query_history: 'Query history', src_derived: 'Derived from existing fields', rowName: 'Metric name', rowSyn: 'Synonyms', rowDesc: 'Description in the model',
    rowExpr: 'Expression', rowHome: 'Home table', rowSrc: 'Source', rowConf: 'Confidence', rawValue: 'Raw value in the model',
    confidence: v => ` · confidence ${v}`, standIn: '(stand-in query files for the demo)',
    vsTitle: 'A database table has only columns', used: ' · used by the expression', more: n => `… ${n} more ${n === 1 ? 'column' : 'columns'}`,
    vsClose: 'A metric is not in the database table. It is a reviewed definition in the semantic model.', locate: n => `Locate ${n} on the canvas`,
    close: 'Close', role_identifier: 'Identifier', role_dimension: 'Dimension', role_measure: 'Measure', role_time: 'Time', role_attribute: 'Attribute',
    primaryKey: 'Primary key', metricsN: n => `Metrics (${n})`, joinsN: n => `Joins (${n})`, fieldsN: n => `Fields (${n})`,
    pathBar: (fact, nt, ne) => `Compile path: fact table <b>${fact}</b>${nt ? ` + ${nt} joined ${nt === 1 ? 'table' : 'tables'}, ${ne} ${ne === 1 ? 'relationship' : 'relationships'}` : ', no joins needed'}`, clearHl: 'Clear highlight',
    emptyTitle: 'No question yet',
    emptyText: 'Pick an example or type a question. The agent shows each MCP tool call on the right, then the SQL that Helios compiled. The tables and relationships it used are marked on the canvas.',
    gloss_search_semantics: 'Search semantics', gloss_describe: 'View definition', gloss_describe_model: 'Model overview', gloss_list_models: 'List models',
    gloss_compile_query: 'Compile SQL', gloss_run_query: 'Run query (demo)',
    dimsN: n => ` · ${n} ${n === 1 ? 'dimension' : 'dimensions'}`, filtersN: n => ` · ${n} ${n === 1 ? 'filter' : 'filters'}`, noArgs: 'no arguments',
    running: 'Running', errPrefix: 'Error · ', stepsN: n => `${n} ${n === 1 ? 'step' : 'steps'}`, toolTime: t => ` · tool time ${t}`,
    thinking: 'The model is choosing the next step…', stepsTitle: 'Agent steps',
    errT_key_missing: 'Key missing', errT_mcp_failed: 'MCP server failed', errT_llm_failed: 'Model call failed', errT_no_compile: 'No SQL produced', errT_x: 'Something went wrong',
    err_key_missing: 'No Mistral API key is configured, so the Ask box cannot call the model. Set MISTRAL_API_KEY (or put the key in ~/tokens/mistral) and restart; the semantic model pages work without it.',
    err_mcp_failed: 'The MCP server (helios mcp) failed to start or connect.', err_llm_failed: 'The model call failed.',
    err_no_compile: 'The model did not call compile_query, so there is no SQL to show. Try rephrasing the question.',
    errParse: 'Could not parse a message from the server.', errConn: 'The connection to the local server was lost. Check that semantic_ask_server.py is still running.',
    modelNote: 'Model comment (text from the large model, for reference only): ', traceLink: 'View call trace ›',
    matched: 'Matched semantics', gMetric: 'Metrics', gDim: 'Dimensions', gFilter: 'Filters', none: 'None',
    rowsTitle: 'Result', rowsCount: n => `run_query · demo only · ${n} ${n === 1 ? 'row' : 'rows'}`,
    runNoRows: 'You ticked "Also execute", but the model did not call run_query, so there are no result rows.',
    sqlTitle: 'Compiled SQL', sqlHead: 'Returned by compile_query, shown as is', copy: 'Copy', copied: 'Copied',
    guard: 'The SQL is generated by the Helios compiler. A large model did not write it.',
    trTitle: 'Call trace', trTotal: 'Total time', trLlm: 'Model calls', trTool: 'Tool calls', trTokens: 'Total tokens',
    times: (n, t) => `${n} · ${t}`, trStep: 'Step', trWhole: 'Whole question', kQuestion: 'Question', kTool: 'Tool', trLlmLabel: 'Model call',
    trDetail: 'Arguments and details', trReq: n => ` · requested ${n} ${n === 1 ? 'tool' : 'tools'}`, trFinal: ' · gave the final comment',
    trNote: 'These are the OpenTelemetry spans that the agent script records: model calls and tool calls. They do not include internal Helios server spans. Prompts and tool output text are not recorded by default.'
  };
  const D = {zh, en};
  const stored = () => { try { return localStorage.getItem('sa-lang'); } catch (_) { return null; } };
  const q = new URLSearchParams(location.search).get('lang');
  const lang = D[q] ? q : D[stored()] ? stored() : 'zh';
  try { localStorage.setItem('sa-lang', lang); } catch (_) { /* private mode */ }
  const T = (key, ...a) => {
    const v = D[lang][key];
    if (v === undefined) return key;
    return typeof v === 'function' ? v(...a) : v;
  };
  // Static shell: data-i18n (text), data-i18n-attr="attr:key;attr:key".
  function applyShell() {
    document.documentElement.lang = T('htmlLang'); document.title = T('pageTitle');
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); el.hidden = !el.textContent; });
    document.querySelectorAll('[data-i18n-attr]').forEach(el => el.dataset.i18nAttr.split(';').forEach(p => { const [a, k] = p.split(':'); el.setAttribute(a, T(k)); }));
    const here = new URLSearchParams(location.search);
    document.querySelectorAll('.sa-lang a').forEach(a => {
      const u = new URLSearchParams(here); u.set('lang', a.dataset.lang); a.href = '?' + u;
      a.classList.toggle('on', a.dataset.lang === lang); if (a.dataset.lang === lang) a.setAttribute('aria-current', 'true');
    });
  }
  window.I18N = {lang, T, D, applyShell};
})();
