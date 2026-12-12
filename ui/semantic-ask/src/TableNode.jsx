// Derived from TableNode in the workspace's Model.jsx: same card (head, field list, key marker), plus table kind and path state.
import {Handle, Position} from '@xyflow/react';

export function TableNode({data, selected}) {
  const {table, open, state, L} = data;   // state: '' | 'fact' | 'hit' | 'dim'
  const cls = 'pf-table-node k-' + table.kind + (selected ? ' selected' : '') + (state ? ' s-' + state : '');
  return <div className={cls} data-node-kind="table" data-table={table.name} data-open={open ? "1" : undefined}>
    <Handle type="target" position={Position.Left} />
    <div className="pf-table-head">
      <strong>{table.name}</strong>
      <span>{L.meta(table.kind, table.fields.length, table.metrics.length)}</span>
    </div>
    {state === 'fact' && <span className="sa-badge">{L.badgeFact}</span>}
    {state === 'hit' && <span className="sa-badge join">{L.badgeJoin}</span>}
    {open && <ul className="pf-table-fields">{table.fields.map(field => <li key={field.name}>
      <span>{field.name}</span>{table.primary_key.includes(field.name) && <em>{L.pk}</em>}</li>)}</ul>}
    <Handle type="source" position={Position.Right} />
  </div>;
}
