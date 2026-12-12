// Derived from the workspace's Flow.jsx (v2-workspace/app/src/Flow.jsx): layout() and RoutedEdge are copied unchanged.
// Canvas is reduced to what this page needs and extended: highlight state (dim / path) is applied without re-laying out,
// and `fit` (a list of node ids) fits the view to the compiled path.
import {useEffect, useMemo, useRef} from 'react';
import {ReactFlow, ReactFlowProvider, Background, Controls, MarkerType, BaseEdge, useNodesState, useEdgesState, useReactFlow} from '@xyflow/react';
import dagre from '@dagrejs/dagre';

export function layout(nodes, edges, {direction = 'LR', ranksep = 90, nodesep = 36} = {}, routes = null) {
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({rankdir: direction, ranksep, nodesep, marginx: 20, marginy: 20});
  graph.setDefaultEdgeLabel(() => ({}));
  nodes.forEach(node => graph.setNode(node.id, {width: node.width, height: node.height}));
  edges.forEach(edge => graph.setEdge(edge.source, edge.target));
  dagre.layout(graph);
  if (routes) edges.forEach(edge => { routes[edge.id] = (graph.edge(edge.source, edge.target)?.points || []).slice(1, -1); });
  return nodes.map(node => {
    const at = graph.node(node.id);
    return {...node, position: {x: at.x - node.width / 2, y: at.y - node.height / 2},
      style: {width: node.width, height: node.height}};
  });
}

function RoutedEdge({id, sourceX, sourceY, targetX, targetY, data, markerEnd, style, interactionWidth}) {
  const points = [{x: sourceX, y: sourceY}, ...(data?.points || []), {x: targetX, y: targetY}];
  let path = `M ${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mid = {x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2};
    path += ` Q ${points[i].x},${points[i].y} ${mid.x},${mid.y}`;
  }
  path += ` L ${targetX},${targetY}`;
  return <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} interactionWidth={interactionWidth} />;
}
const edgeTypes = {routed: RoutedEdge};

const GREY = '#9aa5b8', BLUE = '#2d62df';
const dimStyle = {stroke: '#cfd6e4', strokeWidth: 1, opacity: .35};

function Canvas({nodes, edges, nodeTypes, onSelect, label, labels, fit, fitKey}) {
  const first = useRef(null);
  // layout once, from the first nodes/edges (collapsed heights); later prop changes only restyle
  const [laid, routes] = useMemo(() => {
    const routes = {};
    return [layout(nodes, edges, {nodesep: 14, ranksep: 50}, routes), routes];
  }, [nodes.map(n => n.id).join(), edges.length]);
  const position = useMemo(() => Object.fromEntries(laid.map(n => [n.id, n.position])), [laid]);
  const merged = useMemo(() => nodes.map(n => ({...n, position: position[n.id], style: {width: n.width}, className: n.className})), [nodes, position]);
  const styled = useMemo(() => edges.map(edge => {
    const hit = edge.state === 'hit', dim = edge.state === 'dim';
    return {...edge, type: 'routed', data: {points: routes[edge.id] || []}, interactionWidth: 14,
      style: hit ? {stroke: BLUE, strokeWidth: 3} : dim ? dimStyle : {stroke: GREY, strokeWidth: 1.2},
      zIndex: hit ? 5 : 0,
      markerEnd: {type: MarkerType.ArrowClosed, width: 16, height: 16, color: hit ? BLUE : dim ? '#cfd6e4' : GREY}};
  }), [edges, routes]);
  const [rfNodes, setNodes, onNodesChange] = useNodesState(merged);
  const [rfEdges, setEdges, onEdgesChange] = useEdgesState(styled);
  const flow = useReactFlow();
  const box = useRef(null);
  useEffect(() => {   // the library writes English labels on its control buttons; set them in the page language
    const set = (selector, text) => box.current?.querySelectorAll(selector).forEach(el => { el.setAttribute('title', text); el.setAttribute('aria-label', text); });
    set('.react-flow__controls-zoomin', labels.zoomIn); set('.react-flow__controls-zoomout', labels.zoomOut); set('.react-flow__controls-fitview', labels.fitView);
    box.current?.querySelector('.react-flow__controls')?.setAttribute('aria-label', labels.controls);
  }, [labels.zoomIn, labels.zoomOut, labels.fitView, labels.controls]);
  useEffect(() => {
    setNodes(previous => merged.map(n => ({...n, position: previous.find(p => p.id === n.id)?.position || n.position})));
    setEdges(styled);
  }, [merged, styled]);
  const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    const timer = setTimeout(() => {
      const ids = fit?.length ? fit : null;
      flow.fitView({padding: ids ? 0.25 : 0.08, maxZoom: ids ? 0.85 : 1, duration: first.current && !still() ? 450 : 0, nodes: ids ? ids.map(id => ({id})) : undefined});
      first.current = true;
    }, 60);
    return () => clearTimeout(timer);
  }, [fitKey]);
  return <div className="pf-canvas sa-canvas" role="region" aria-label={label} ref={box}
    onScrollCapture={event => { if (event.target.scrollLeft || event.target.scrollTop) event.target.scrollTo(0, 0); }}>
    <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
      onNodeClick={(_, node) => onSelect?.(node)} fitView fitViewOptions={{padding: 0.08, maxZoom: 1}} minZoom={0.15} maxZoom={2}
      nodesConnectable={false} proOptions={{hideAttribution: true}}>
      <Background gap={20} size={1} color="#e3e7ef" />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  </div>;
}

export default function Flow(props) {
  return <ReactFlowProvider><Canvas {...props} /></ReactFlowProvider>;
}
