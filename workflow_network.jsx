import { useState, useRef, useCallback, useEffect } from "react";

const NODE_TYPES = {
  trigger:  { label: "Trigger",  color: "#d97706", bg: "#1c1400", border: "#78350f" },
  process:  { label: "Process",  color: "#3b82f6", bg: "#0d1626", border: "#1e3a5f" },
  decision: { label: "Decision", color: "#a855f7", bg: "#160d26", border: "#4a1d7a" },
  api:      { label: "API Call", color: "#10b981", bg: "#041a12", border: "#065f46" },
  output:   { label: "Output",   color: "#f43f5e", bg: "#1a040a", border: "#7f1d1d" },
};

const NODE_W = 180;
const NODE_H = 72;
const PORT_R = 6;

const ICONS = {
  trigger:  "⚡",
  process:  "⚙",
  decision: "◆",
  api:      "⬡",
  output:   "✦",
};

const INITIAL_NODES = [
  { id: "n1", type: "trigger",  label: "User submits form",    x: 60,  y: 180 },
  { id: "n2", type: "process",  label: "Validate input",       x: 300, y: 100 },
  { id: "n3", type: "decision", label: "Is valid?",            x: 540, y: 100 },
  { id: "n4", type: "api",      label: "Call Claude API",      x: 780, y: 40  },
  { id: "n5", type: "process",  label: "Send error email",     x: 780, y: 200 },
  { id: "n6", type: "output",   label: "Return AI response",   x: 1020,y: 40  },
];

const INITIAL_EDGES = [
  { id: "e1", from: "n1", to: "n2" },
  { id: "e2", from: "n2", to: "n3" },
  { id: "e3", from: "n3", to: "n4", label: "yes" },
  { id: "e4", from: "n3", to: "n5", label: "no" },
  { id: "e5", from: "n4", to: "n6" },
];

function bezier(x1, y1, x2, y2) {
  const cx = (x1 + x2) / 2;
  return `M${x1},${y1} C${cx},${y1} ${cx},${y2} ${x2},${y2}`;
}

function EdgeLine({ edge, nodes, selected, onClick }) {
  const src = nodes.find(n => n.id === edge.from);
  const tgt = nodes.find(n => n.id === edge.to);
  if (!src || !tgt) return null;
  const x1 = src.x + NODE_W;
  const y1 = src.y + NODE_H / 2;
  const x2 = tgt.x;
  const y2 = tgt.y + NODE_H / 2;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const color = selected ? "#60a5fa" : "#334155";
  return (
    <g onClick={() => onClick(edge.id)} style={{ cursor: "pointer" }}>
      <path d={bezier(x1, y1, x2, y2)} fill="none" stroke="transparent" strokeWidth={12} />
      <path d={bezier(x1, y1, x2, y2)} fill="none" stroke={color} strokeWidth={selected ? 2 : 1.5}
        strokeDasharray={selected ? "none" : "none"} markerEnd="url(#arrow)" opacity={0.85} />
      {edge.label && (
        <text x={mx} y={my - 8} textAnchor="middle" fontSize={10} fill="#64748b"
          style={{ fontFamily: "monospace", userSelect: "none" }}>{edge.label}</text>
      )}
    </g>
  );
}

function WorkflowNode({ node, selected, onMouseDown, onClick, connecting, onPortClick }) {
  const type = NODE_TYPES[node.type];
  return (
    <g transform={`translate(${node.x},${node.y})`}
      onMouseDown={e => onMouseDown(e, node.id)}
      onClick={e => { e.stopPropagation(); onClick(node.id); }}
      style={{ cursor: "grab", userSelect: "none" }}>

      {/* Shadow */}
      <rect x={3} y={4} width={NODE_W} height={NODE_H} rx={10}
        fill="black" opacity={0.35} />

      {/* Card */}
      <rect width={NODE_W} height={NODE_H} rx={10}
        fill={type.bg} stroke={selected ? type.color : type.border}
        strokeWidth={selected ? 2 : 1} />

      {/* Left accent bar */}
      <rect width={4} height={NODE_H - 16} x={0} y={8} rx={2} fill={type.color} />

      {/* Icon */}
      <text x={20} y={NODE_H / 2 + 5} fontSize={16} fill={type.color}
        style={{ fontFamily: "monospace" }}>{ICONS[node.type]}</text>

      {/* Type label */}
      <text x={40} y={28} fontSize={9} fill={type.color} opacity={0.7}
        style={{ fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>
        {NODE_TYPES[node.type].label}
      </text>

      {/* Main label */}
      <text x={40} y={47} fontSize={12} fill="#e2e8f0"
        style={{ fontFamily: "'DM Sans', system-ui, sans-serif", fontWeight: 500 }}>
        {node.label.length > 18 ? node.label.slice(0, 18) + "…" : node.label}
      </text>

      {/* Output port */}
      <circle cx={NODE_W} cy={NODE_H / 2} r={PORT_R}
        fill={connecting ? "#10b981" : type.bg} stroke={connecting ? "#10b981" : type.color}
        strokeWidth={1.5} style={{ cursor: "crosshair" }}
        onClick={e => { e.stopPropagation(); onPortClick(node.id, "out"); }} />

      {/* Input port */}
      <circle cx={0} cy={NODE_H / 2} r={PORT_R}
        fill={type.bg} stroke={type.border} strokeWidth={1.5}
        style={{ cursor: "crosshair" }}
        onClick={e => { e.stopPropagation(); onPortClick(node.id, "in"); }} />
    </g>
  );
}

let nextId = 7;

export default function WorkflowEditor() {
  const [nodes, setNodes] = useState(INITIAL_NODES);
  const [edges, setEdges] = useState(INITIAL_EDGES);
  const [selected, setSelected] = useState(null);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [dragging, setDragging] = useState(null);
  const [connecting, setConnecting] = useState(null);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const svgRef = useRef();
  const canvasRef = useRef();

  const toCanvas = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: (e.clientX - rect.left - pan.x), y: (e.clientY - rect.top - pan.y) };
  }, [pan]);

  const onMouseMove = useCallback((e) => {
    const p = toCanvas(e);
    setMouse(p);
    if (dragging) {
      setNodes(prev => prev.map(n => n.id === dragging.id
        ? { ...n, x: p.x - dragging.ox, y: p.y - dragging.oy } : n));
    }
  }, [dragging, toCanvas]);

  const onMouseUp = useCallback(() => setDragging(null), []);

  const onNodeMouseDown = useCallback((e, id) => {
    e.stopPropagation();
    if (connecting) return;
    const p = toCanvas(e);
    const node = nodes.find(n => n.id === id);
    setDragging({ id, ox: p.x - node.x, oy: p.y - node.y });
  }, [connecting, nodes, toCanvas]);

  const onPortClick = useCallback((nodeId, dir) => {
    if (dir === "out") {
      setConnecting(nodeId);
    } else if (dir === "in" && connecting && connecting !== nodeId) {
      const exists = edges.some(e => e.from === connecting && e.to === nodeId);
      if (!exists) {
        setEdges(prev => [...prev, { id: "e" + nextId++, from: connecting, to: nodeId }]);
      }
      setConnecting(null);
    }
  }, [connecting, edges]);

  const addNode = () => {
    const types = Object.keys(NODE_TYPES);
    const type = types[nextId % types.length];
    setNodes(prev => [...prev, {
      id: "n" + nextId++, type,
      label: "New node",
      x: 200 + Math.random() * 300,
      y: 100 + Math.random() * 200,
    }]);
  };

  const deleteSelected = () => {
    if (!selected) return;
    if (selected.startsWith("n")) {
      setNodes(p => p.filter(n => n.id !== selected));
      setEdges(p => p.filter(e => e.from !== selected && e.to !== selected));
    } else {
      setEdges(p => p.filter(e => e.id !== selected));
    }
    setSelected(null);
  };

  const canvasW = 1300;
  const canvasH = 520;

  const liveEdge = connecting ? (() => {
    const src = nodes.find(n => n.id === connecting);
    if (!src) return null;
    return { x1: src.x + NODE_W, y1: src.y + NODE_H / 2, x2: mouse.x, y2: mouse.y };
  })() : null;

  return (
    <div style={{ fontFamily: "'DM Sans', system-ui, sans-serif", background: "#030712", borderRadius: 16, overflow: "hidden", border: "1px solid #1e293b", minHeight: 600 }}>

      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: "1px solid #1e293b", background: "#0b1120" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.05em", marginRight: 8 }}>WORKFLOW EDITOR</span>
        <button onClick={addNode} style={{ fontSize: 12, padding: "5px 14px", borderRadius: 8, background: "#1e293b", border: "1px solid #334155", color: "#94a3b8", cursor: "pointer" }}>
          + Add node
        </button>
        {selected && (
          <button onClick={deleteSelected} style={{ fontSize: 12, padding: "5px 14px", borderRadius: 8, background: "#1a0a0a", border: "1px solid #7f1d1d", color: "#f87171", cursor: "pointer" }}>
            ✕ Delete
          </button>
        )}
        {connecting && (
          <span style={{ fontSize: 12, color: "#10b981", marginLeft: "auto" }}>
            Click an input port (left dot) to connect · <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => setConnecting(null)}>cancel</span>
          </span>
        )}
        <span style={{ marginLeft: "auto", fontSize: 11, color: "#334155" }}>
          {nodes.length} nodes · {edges.length} edges
        </span>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 16, padding: "8px 16px", borderBottom: "1px solid #0f172a", background: "#080f1e" }}>
        {Object.entries(NODE_TYPES).map(([k, v]) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: v.color }}>
            <span>{ICONS[k]}</span><span style={{ opacity: 0.7 }}>{v.label}</span>
          </div>
        ))}
        <div style={{ marginLeft: "auto", fontSize: 11, color: "#334155" }}>Drag nodes · Click ports to connect</div>
      </div>

      {/* Canvas */}
      <div ref={canvasRef} style={{ position: "relative", overflow: "hidden", height: 520, cursor: connecting ? "crosshair" : "default" }}
        onMouseMove={onMouseMove} onMouseUp={onMouseUp}
        onClick={() => { setSelected(null); if (connecting) setConnecting(null); }}>

        {/* Dot grid background */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="dots" x={pan.x % 24} y={pan.y % 24} width={24} height={24} patternUnits="userSpaceOnUse">
              <circle cx={1} cy={1} r={0.8} fill="#1e293b" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
        </svg>

        {/* Main SVG for edges */}
        <svg ref={svgRef} style={{ position: "absolute", inset: 0, width: canvasW, height: canvasH, overflow: "visible", pointerEvents: "none" }}
          viewBox={`${-pan.x} ${-pan.y} ${canvasW} ${canvasH}`}>
          <defs>
            <marker id="arrow" markerWidth={8} markerHeight={8} refX={6} refY={3} orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill="#334155" />
            </marker>
          </defs>
          <g pointerEvents="all">
            {edges.map(e => (
              <EdgeLine key={e.id} edge={e} nodes={nodes}
                selected={selected === e.id}
                onClick={id => setSelected(id)} />
            ))}
            {liveEdge && (
              <path d={bezier(liveEdge.x1, liveEdge.y1, liveEdge.x2, liveEdge.y2)}
                fill="none" stroke="#10b981" strokeWidth={1.5} strokeDasharray="5,4" opacity={0.8} />
            )}
          </g>
        </svg>

        {/* Nodes SVG */}
        <svg style={{ position: "absolute", inset: 0, width: canvasW, height: canvasH, overflow: "visible" }}
          viewBox={`${-pan.x} ${-pan.y} ${canvasW} ${canvasH}`}>
          {nodes.map(node => (
            <WorkflowNode key={node.id} node={node}
              selected={selected === node.id}
              connecting={connecting === node.id}
              onMouseDown={onNodeMouseDown}
              onClick={id => setSelected(id)}
              onPortClick={onPortClick} />
          ))}
        </svg>
      </div>

      {/* Status bar */}
      <div style={{ padding: "8px 16px", borderTop: "1px solid #1e293b", background: "#0b1120", fontSize: 11, color: "#334155", display: "flex", gap: 20 }}>
        <span>Right dot = output port · Left dot = input port</span>
        <span style={{ marginLeft: "auto" }}>Select an edge or node then click Delete to remove it</span>
      </div>
    </div>
  );
}
