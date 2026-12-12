// window.SemanticCanvas.mount(element, props) -> {update(props), unmount()}. app.js owns the page; this file only draws the graph.
import {createRoot} from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import Flow from './Flow.jsx';
import {TableNode} from './TableNode.jsx';

const nodeTypes = {pfTable: TableNode};   // module level: an inline object remounts every node
const ROW = 22;

// props: {model, labels (all visible strings, from app.js), open:Set, selected, path:{fact, tables:Set, edges:Set}|null, fitKey, onSelect(name)}
function build({model, labels, open, selected, path}) {
  const nodes = model.datasets.map(table => {
    const state = !path ? '' : table.name === path.fact ? 'fact' : path.tables.has(table.name) ? 'hit' : 'dim';
    return {id: table.name, type: 'pfTable', width: 200, height: 60, className: state === 'dim' ? 'dimmed' : '',
      data: {table, open: open.has(table.name), state, L: labels}, selected: table.name === selected};
  });
  const seen = new Set();
  const edges = model.relationships.filter(rel => { const k = rel.from + '>' + rel.to; return !seen.has(k) && seen.add(k); })
    .map(rel => ({id: rel.from + '>' + rel.to, source: rel.from, target: rel.to, state: !path ? '' : path.edges.has(rel.from + '>' + rel.to) ? 'hit' : 'dim'}));
  return {nodes, edges};
}

window.SemanticCanvas = {
  mount(element, props) {
    const root = createRoot(element);
    const draw = p => {
      const {nodes, edges} = build(p);
      root.render(<Flow nodes={nodes} edges={edges} nodeTypes={nodeTypes} label={p.labels.graph} labels={p.labels} fit={p.focus ? [p.focus] : p.path ? [p.path.fact, ...p.path.tables] : null}
        fitKey={p.fitKey} onSelect={node => p.onSelect(node.id)} />);
    };
    draw(props);
    return {update: draw, unmount: () => root.unmount()};
  }
};
