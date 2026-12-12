import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Download, Play, Terminal, Upload } from 'lucide-react';
import { logDemoScenarioRun, saveDemoScenario, useMockStore } from '../data/mockStore';
import { explainStep, inspectScenario, makeScenarioNode, parseScenario, scenarioLimits, scenarioTypes } from '../data/scenarios';
import { buttonClass, fieldClass, normalizeSearch, primaryClass } from './ManagerControls';

const cell = 'grid gap-1 text-xs text-slate-400';
const delay = 350;
const defaultViewport = { left: 0, top: 0, width: 800, height: 540 };
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export default function ScenarioBuilder({ NodeCard, edgePath, portPoint, cardWidth, cardHeight }) {
  const { scenario, devices, sessions, profiles, questions } = useMockStore();
  const [selectedId, setSelectedId] = useState(scenario.nodes[0]?.id ?? '');
  const [sourceId, setSourceId] = useState('');
  const [deviceId, setDeviceId] = useState(devices[0]?.id ?? '');
  const [notice, setNotice] = useState(null);
  const [run, setRun] = useState(null);
  const [position, setPosition] = useState(null);
  const [importing, setImporting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showProperties, setShowProperties] = useState(() => matchMedia('(min-width: 1024px)').matches);
  const [showLibrary, setShowLibrary] = useState(() => matchMedia('(min-width: 1024px)').matches);
  const [showLog, setShowLog] = useState(false);
  const wire = useRef(null);
  const [wireEnd, setWireEnd] = useState(null);
  const [nodeQuery, setNodeQuery] = useState('');
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState(false);
  const [viewport, setViewport] = useState(defaultViewport);
  const nextScroll = useRef(null);
  const pan = useRef(null);
  const picker = useRef(null);
  const canvas = useRef(null);
  const drag = useRef(null);
  const active = run?.path[run.index];
  const device = devices.find(({ id }) => id === deviceId);
  const selected = scenario.nodes.find(({ id }) => id === selectedId);
  const locked = Boolean(active);
  const startId = scenario.nodes.find((node) => node.type === 'START')?.id;
  const hasStop = scenario.nodes.some((node) => node.type === 'STOP');
  const canAdd = (type) => !locked && Object.hasOwn(scenarioTypes, type) && scenario.nodes.length < scenarioLimits.nodes &&
    (type !== 'START' || !startId) && (type !== 'STOP' || !hasStop);
  const waiting = active?.type === 'USER_REVIEW';
  const world = useMemo(() => ({
    width: Math.max(530, ...scenario.nodes.map(({ x }) => x + cardWidth + 80)),
    height: Math.max(430, ...scenario.nodes.map(({ y }) => y + cardHeight + 80)),
  }), [scenario.nodes, cardWidth, cardHeight]);
  const width = Math.max(world.width, (position?.x ?? 0) + cardWidth + 80);
  const height = Math.max(world.height, (position?.y ?? 0) + cardHeight + 80);
  const byId = useMemo(() => new Map(scenario.nodes.map((node) => [node.id, node])), [scenario.nodes]);
  const overview = zoom < 0.3;
  const view = { x: viewport.left / zoom, y: viewport.top / zoom, width: viewport.width / zoom, height: viewport.height / zoom };
  const contains = (left, top, right, bottom) =>
    right >= view.x - 150 && bottom >= view.y - 150 &&
    left <= view.x + view.width + 150 && top <= view.y + view.height + 150;
  const drawNode = (node) => node?.id === position?.id && position ? { ...node, ...position } : node;
  const visibleNodes = scenario.nodes
    .filter((node) => node.id === position?.id || node.id === drag.current?.id ||
      contains(node.x, node.y, node.x + cardWidth, node.y + cardHeight))
    .map(drawNode);
  const targetId = scenario.edges.find(({ from }) => from === selectedId)?.to;
  const options = useMemo(() => {
    const query = normalizeSearch(nodeQuery);
    const result = scenario.nodes.filter((node) => !query || normalizeSearch(node.title + ' ' + node.id).includes(query)).slice(0, 80);
    const included = new Set(result.map(({ id }) => id));
    for (const id of [selectedId, targetId]) {
      if (id && !included.has(id) && byId.has(id)) {
        result.push(byId.get(id));
        included.add(id);
      }
    }
    return result;
  }, [scenario.nodes, nodeQuery, byId, selectedId, targetId]);

  useEffect(() => {
    const desktop = matchMedia('(min-width: 1024px)');
    function closeOnMobile(event) {
      if (!event.matches) {
        setShowLibrary(false);
        setShowProperties(false);
      }
    }
    desktop.addEventListener('change', closeOnMobile);
    return () => desktop.removeEventListener('change', closeOnMobile);
  }, []);

  function toggleLibrary() {
    if (!showLibrary && matchMedia('(max-width: 1023px)').matches) setShowProperties(false);
    setShowLibrary(!showLibrary);
  }

  function toggleProperties() {
    if (!showProperties && matchMedia('(max-width: 1023px)').matches) setShowLibrary(false);
    setShowProperties(!showProperties);
  }

  function syncViewport() {
    const element = canvas.current;
    if (!element) return;
    const next = { left: element.scrollLeft, top: element.scrollTop, width: element.clientWidth, height: element.clientHeight };
    setViewport((previous) => Object.keys(next).every((key) => next[key] === previous[key]) ? previous : next);
  }

  useLayoutEffect(() => {
    syncViewport();
    const observer = new ResizeObserver(syncViewport);
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!nextScroll.current) return;
    const point = nextScroll.current;
    nextScroll.current = null;
    canvas.current.scrollTo(point.x, point.y);
    syncViewport();
  }, [zoom]);

  function changeZoom(next, fit = false) {
    const element = canvas.current;
    const x = fit ? 0 : (element.scrollLeft + element.clientWidth / 2) * next / zoom - element.clientWidth / 2;
    const y = fit ? 0 : (element.scrollTop + element.clientHeight / 2) * next / zoom - element.clientHeight / 2;
    if (next === zoom) {
      element.scrollTo(x, y);
      return;
    }
    nextScroll.current = { x, y };
    setZoom(next);
  }

  function focusNode(node, scale = zoom) {
    const element = canvas.current;
    if (!node || !element) return;
    element.scrollTo(
      (node.x + cardWidth / 2) * scale - element.clientWidth / 2,
      (node.y + cardHeight / 2) * scale - element.clientHeight / 2,
    );
  }

  useEffect(() => {
    if (!active) return;
    const element = canvas.current;
    if (active.x * zoom < element.scrollLeft || active.y * zoom < element.scrollTop ||
        (active.x + cardWidth) * zoom > element.scrollLeft + element.clientWidth ||
        (active.y + cardHeight) * zoom > element.scrollTop + element.clientHeight) focusNode(active);
  }, [active, zoom, cardWidth, cardHeight]);

  useEffect(() => {
    if (!active || waiting) return;
    const timer = setTimeout(() => advance(run), run.path.length > 100 ? 35 : delay);
    return () => clearTimeout(timer);
  }, [run, active, waiting]);

  function advance(current) {
    const node = current.path[current.index];
    if (!node) return;
    const index = current.index + 1;
    setRun({ ...current, index, trace: [...current.trace, { id: node.id, title: node.title, detail: explainStep(node.type, current.context) }] });
    if (index === current.path.length) logDemoScenarioRun(current.name, 'Hoàn thành');
  }

  function validate(startRun = false) {
    const { errors, path } = inspectScenario(scenario);
    if (!scenario.name.trim()) errors.unshift('Nhập tên kịch bản.');
    if (scenario.nodes.some(({ title }) => !title.trim())) errors.unshift('Có node chưa có tiêu đề.');
    setNotice(errors.length ? { errors } : { text: path.length + ' node hợp lệ.' });
    if (startRun && !errors.length && device) {
      const session = [...sessions].reverse().find((item) => item.deviceId === device.id);
      setSourceId('');
      setShowLog(true);
      setRun({
        name: scenario.name, index: 0, trace: [], path,
        context: { device, session, profile: profiles[0], question: questions[0] },
      });
    }
  }

  function updateNode(id, patch) {
    saveDemoScenario({ ...scenario, nodes: scenario.nodes.map((node) => node.id === id ? { ...node, ...patch } : node) });
    setNotice(null);
  }

  function connect(from, to) {
    const source = byId.get(from);
    const target = byId.get(to);
    if (locked || !source || source.type === 'STOP' || (to && (!target || target.type === 'START' || from === to))) return;
    const edges = scenario.edges.filter((edge) => edge.from !== from);
    if (to) edges.push({ from, to });
    saveDemoScenario({ ...scenario, edges });
    setSourceId('');
    setNotice(null);
  }

  function selectNode(id) {
    if (sourceId) connect(sourceId, id);
    setSelectedId(id);
  }

  function addNode(type, point) {
    if (!canAdd(type)) return;
    const id = crypto.randomUUID();
    const columns = scenario.nodes.length >= 80 ? 12 : 3;
    const occupied = new Set(scenario.nodes.map(({ x, y }) => Math.round(x / 270) + ':' + Math.round(y / 155)));
    let index = 0;
    while (occupied.has(index % columns + ':' + Math.floor(index / columns))) index++;
    const node = makeScenarioNode(type, id,
      point?.x ?? 28 + index % columns * 270,
      point?.y ?? 28 + Math.floor(index / columns) * 155);
    if (zoom < 0.3) changeZoom(1);
    saveDemoScenario({ ...scenario, nodes: [...scenario.nodes, node] });
    setSelectedId(id);
    setNotice(null);
    requestAnimationFrame(() => focusNode(node, zoom < 0.3 ? 1 : zoom));
  }

  function deleteNode(id) {
    if (locked) return;
    saveDemoScenario({
      ...scenario, nodes: scenario.nodes.filter((node) => node.id !== id),
      edges: scenario.edges.filter(({ from, to }) => from !== id && to !== id),
    });
    if (selectedId === id) setSelectedId('');
    if (sourceId === id) setSourceId('');
    setNotice(null);
  }

  function beginDrag(event, node) {
    if (locked || sourceId || panning || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: node.id, pointerId: event.pointerId, x: node.x, y: node.y, sx: event.clientX, sy: event.clientY, zoom };
  }

  function dragPosition(event) {
    const moving = drag.current;
    if (!moving || moving.pointerId !== event.pointerId) return null;
    return {
      id: moving.id,
      x: clamp(moving.x + (event.clientX - moving.sx) / moving.zoom, 0, scenarioLimits.coordinate),
      y: clamp(moving.y + (event.clientY - moving.sy) / moving.zoom, 0, scenarioLimits.coordinate),
    };
  }

  function endDrag(event) {
    const next = dragPosition(event);
    if (!next) return;
    const { id, x, y } = next;
    const moved = x !== drag.current.x || y !== drag.current.y;
    drag.current = null;
    setPosition(null);
    if (moved && event.type !== 'pointercancel') updateNode(id, { x, y });
  }

  async function importJson(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file || locked) return;
    setImporting(true);
    try {
      if (file.size > scenarioLimits.fileBytes) throw new Error('Tệp tối đa 8 MB.');
      const imported = parseScenario(await file.text());
      saveDemoScenario(imported);
      setSelectedId(imported.nodes[0]?.id ?? '');
      setSourceId('');
      setNodeQuery('');
      requestAnimationFrame(() => focusNode(imported.nodes[0]));
      setNotice({ text: 'Đã nhập kịch bản.' });
    } catch (error) {
      setNotice({ errors: [error instanceof SyntaxError ? 'JSON không hợp lệ.' : error.message] });
    } finally {
      setImporting(false);
    }
  }

  function exportJson() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, ...scenario }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kich-ban-demo.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function canvasPoint(event) {
    const bounds = canvas.current.getBoundingClientRect();
    return { x: (event.clientX - bounds.left + canvas.current.scrollLeft) / zoom,
      y: (event.clientY - bounds.top + canvas.current.scrollTop) / zoom };
  }

  function beginWire(event, id) {
    if (locked || panning || event.button !== 0) return;
    canvas.current.setPointerCapture(event.pointerId);
    wire.current = { id, pointerId: event.pointerId };
    setSourceId(id);
    setWireEnd(canvasPoint(event));
  }

  function dropNode(event) {
    const type = event.dataTransfer.getData('application/x-survey-node');
    if (!canAdd(type)) return;
    event.preventDefault();
    const point = canvasPoint(event);
    addNode(type, {
      x: clamp(point.x - cardWidth / 2, 0, scenarioLimits.coordinate),
      y: clamp(point.y - cardHeight / 2, 0, scenarioLimits.coordinate),
    });
  }

  function beginPan(event) {
    if ((!panning && event.button !== 1) || drag.current) return;
    event.preventDefault();
    canvas.current.setPointerCapture(event.pointerId);
    pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: canvas.current.scrollLeft, top: canvas.current.scrollTop };
  }

  function moveCanvas(event) {
    if (wire.current?.pointerId === event.pointerId) {
      setWireEnd(canvasPoint(event));
      return;
    }
    const moving = pan.current;
    if (moving?.id === event.pointerId) {
      canvas.current.scrollTo(moving.left - event.clientX + moving.x, moving.top - event.clientY + moving.y);
      return;
    }
    const next = dragPosition(event);
    if (next) setPosition(next);
  }

  function endCanvasMove(event) {
    if (wire.current?.pointerId === event.pointerId) {
      const from = wire.current.id;
      wire.current = null;
      setWireEnd(null);
      if (event.type === 'pointercancel') {
        setSourceId('');
      } else {
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-node-id]')?.dataset.nodeId;
        if (target && target !== from) connect(from, target);
      }
      return;
    }
    if (pan.current?.id === event.pointerId) pan.current = null;
    else endDrag(event);
  }

  return (
    <div className={`flex h-full min-w-0 flex-col overflow-hidden bg-slate-950 ${expanded ? 'fixed inset-0 z-[60]' : ''}`}
      onKeyDown={(event) => { if (event.key === 'Escape' && expanded) setExpanded(false); }}>
      <section className="shrink-0 space-y-2 border-b border-slate-800 bg-slate-900 px-3 py-2"  aria-label="Thanh công cụ kịch bản">
        <div className="grid grid-cols-2 gap-2">
          <label className={cell}>Tên kịch bản
            <input className={fieldClass} value={scenario.name} maxLength={100} disabled={locked}
              onChange={(event) => { saveDemoScenario({ ...scenario, name: event.target.value }); setNotice(null); }} />
          </label>
          <label className={cell}>Thiết bị Dry Run
            <select className={fieldClass} value={deviceId} disabled={locked} onChange={(event) => setDeviceId(event.target.value)}>
              <option value="" hidden>Chọn thiết bị demo</option>
              {devices.map(({ id, name }) => <option key={id} value={id}>{name} · {id}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={buttonClass} onClick={toggleLibrary} aria-expanded={showLibrary}>Thư viện node</button>
          <button className={buttonClass} onClick={toggleProperties} aria-expanded={showProperties}>Thuộc tính</button>
          <button className={buttonClass} onClick={() => setExpanded((value) => !value)}>{expanded ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</button>
          <input ref={picker} type="file" accept=".json,application/json" onChange={importJson} hidden />
          <button className={buttonClass} disabled={locked || importing} onClick={() => picker.current.click()}><Upload size={14} /> Nhập JSON</button>
          <button className={buttonClass} onClick={exportJson}><Download size={14} /> Xuất JSON</button>
          <button className={buttonClass} disabled={locked} onClick={() => validate()}>Validate</button>
          <button className={primaryClass} disabled={locked || importing || !device} onClick={() => validate(true)}><Play size={14} /> Dry Run</button>
          {locked && <button className={buttonClass} onClick={() => {
            setRun({ ...run, index: run.path.length, cancelled: true });
            logDemoScenarioRun(run.name, 'Đã dừng');
          }}>Dừng Dry Run</button>}
        </div>
        {notice?.text && <p role="status" className="text-sm text-green-300">{notice.text}</p>}
        {notice?.errors && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-red-300">
          {notice.errors.map((error, index) => <li key={index}>{error}</li>)}
        </ul>}
      </section>

      <div className="relative flex min-h-0 min-w-0 flex-1">
        {showLibrary && <aside className="absolute inset-y-0 left-0 z-20 w-52 max-w-[75vw] overflow-auto border-r border-slate-800 bg-slate-900 p-2 lg:static lg:w-48 lg:shrink-0" aria-label="Thư viện node">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Thư viện node</h2>
            <button className="text-sm text-slate-400 lg:hidden" type="button" aria-label="Đóng thư viện node" onClick={() => setShowLibrary(false)}>✕</button>
          </div>
          <div className="space-y-1.5">
            {Object.entries(scenarioTypes).map(([type, [label, description, category]]) => (
              <button key={type} type="button" disabled={!canAdd(type)} draggable={canAdd(type)}
                onDragStart={(event) => event.dataTransfer.setData('application/x-survey-node', type)}
                onClick={() => { addNode(type); if (matchMedia('(max-width: 1023px)').matches) setShowLibrary(false); }}
                className={`block w-full rounded border border-l-4 border-slate-800 bg-slate-950 p-2 text-left hover:bg-slate-800 disabled:opacity-40 ${{
                  START: 'border-l-yellow-500', UI: 'border-l-blue-500', LOGIC: 'border-l-purple-500', SYSTEM: 'border-l-orange-500',
                }[category] ?? 'border-l-cyan-500'}`}>
                <span className="block text-xs font-semibold text-cyan-200">{label}</span>
                <span className="block text-xs text-slate-400">{description}</span>
              </button>
            ))}
          </div>
        </aside>}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Canvas kịch bản">
          <div className="shrink-0 space-y-2 border-b border-slate-800 bg-slate-900/70 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Canvas · {scenario.nodes.length.toLocaleString('vi-VN')} node</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={() => changeZoom(Math.max(0.1, zoom / 1.25))} disabled={zoom <= 0.1} aria-label="Thu nhỏ canvas">−</button>
              <button className={buttonClass} onClick={() => changeZoom(1)} aria-label="Đặt zoom về 100%">{Number((zoom * 100).toFixed(1))}%</button>
              <button className={buttonClass} onClick={() => changeZoom(Math.min(2, Math.max(0.1, zoom * 1.25)))} disabled={zoom >= 2} aria-label="Phóng to canvas">+</button>
              <button className={buttonClass} onClick={() => changeZoom(Math.min(1, (canvas.current.clientWidth - 12) / width, (canvas.current.clientHeight - 12) / height), true)}>Vừa khung</button>
              <button className={buttonClass} onClick={() => setPanning((value) => !value)} aria-pressed={panning}>Kéo canvas</button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="search" aria-label="Tìm node theo tên hoặc ID" placeholder="Tìm node theo tên hoặc ID" className={fieldClass + ' min-w-0 flex-1 sm:max-w-56'}
              value={nodeQuery} onChange={(event) => setNodeQuery(event.target.value)} />
            <select aria-label="Đi tới node" className={fieldClass + ' min-w-0 flex-1 sm:max-w-56'} value={selectedId}
              onChange={(event) => { selectNode(event.target.value); focusNode(byId.get(event.target.value)); }}>
              <option value="">Đi tới node…</option>
              {options.map((node) => <option key={node.id} value={node.id}>{node.title || node.id} · {node.id}</option>)}
            </select>
            {selected && <button className={buttonClass + ' shrink-0'} aria-label="Đến node đang chọn" title="Đến node đang chọn" onClick={() => { changeZoom(1); requestAnimationFrame(() => focusNode(selected, 1)); }}><Crosshair size={16} aria-hidden="true" /></button>}
          </div>
          {overview && <p className="text-xs text-slate-400">Bản đồ tổng thể. Phóng to hoặc chọn node để chỉnh sửa.</p>}
          {sourceId && <p className="text-xs text-cyan-200">Đang nối từ {byId.get(sourceId)?.title}. <button className="underline" onClick={() => setSourceId('')}>Hủy nối</button></p>}
          </div>
          <div ref={canvas} aria-label="Vùng vẽ kịch bản" className={`min-h-0 flex-1 overflow-auto bg-slate-950 ${panning ? 'touch-none cursor-grab' : ''}`} tabIndex={0}
            onDragOver={(event) => { if (event.dataTransfer.types.includes('application/x-survey-node')) event.preventDefault(); }}
            onDrop={dropNode} onScroll={syncViewport} onPointerDown={beginPan} onPointerMove={moveCanvas} onPointerUp={endCanvasMove} onPointerCancel={endCanvasMove}>
            <div className="relative overflow-hidden" style={{ width: Math.ceil(width * zoom), height: Math.ceil(height * zoom) }}>
              <div className="absolute origin-top-left" style={{ width, height, transform: `scale(${zoom})`, backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
                <svg width={view.width} height={view.height} viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
                  style={{ left: view.x, top: view.y }} className="pointer-events-none absolute" aria-hidden="true">
                  {scenario.edges.map(({ from, to }) => {
                    const start = drawNode(byId.get(from));
                    const end = drawNode(byId.get(to));
                    if (!start || !end) return null;
                    const a = portPoint(start, 'TRUE');
                    const b = portPoint(end, 'IN');
                    const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
                    const dy = Math.max(40, Math.abs(b.y - a.y) * 0.5);
                    if (!contains(Math.min(a.x, b.x - dx), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y + dy, b.y))) return null;
                    return <path key={from} d={edgePath(a, b, true)} fill="none" stroke="#0891b2" strokeWidth="3" />;
                  })}
                  {wireEnd && sourceId && byId.has(sourceId) && (
                    <path d={edgePath(portPoint(byId.get(sourceId), 'TRUE'), wireEnd, true)}
                      fill="none" stroke="#67e8f9" strokeWidth="3" strokeDasharray="6 4" />
                  )}
                </svg>
                {overview && (
                  <svg width={view.width} height={view.height} viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
                    style={{ left: view.x, top: view.y }} className="pointer-events-none absolute" aria-hidden="true">
                    <path data-overview-count={visibleNodes.length} fill="#164e63" stroke="#22d3ee" strokeWidth={5}
                      d={visibleNodes.map(({ x, y }) => `M${x},${y}h${cardWidth}v${cardHeight}h-${cardWidth}z`).join('')} />
                    {visibleNodes.filter(({ id }) => id === selectedId || id === active?.id).map(({ id, x, y }) => (
                      <rect key={id} x={x} y={y} width={cardWidth} height={cardHeight} fill={id === active?.id ? '#f59e0b' : '#22d3ee'} />
                    ))}
                  </svg>
                )}
                {!overview && visibleNodes.map((node) => (
                  <NodeCard key={node.id} node={node} simulation isHovered={node.id === selectedId || node.id === sourceId}
                    isDragging={position?.id === node.id} running={active?.id === node.id} canDelete={!locked && node.id !== startId}
                    onPointerDown={beginDrag} onSelect={panning ? undefined : selectNode} onDelete={deleteNode}
                    onDoubleClick={() => {
                      setSelectedId(node.id);
                      if (matchMedia('(max-width: 1023px)').matches) setShowLibrary(false);
                      setShowProperties(true);
                    }}
                    onPortPointerDown={beginWire}
                    onPortDown={(_, id) => { if (!locked && !panning) setSourceId(id); }} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {showProperties && <section className="absolute inset-y-0 right-0 z-20 w-56 max-w-[80vw] space-y-3 overflow-auto border-l border-slate-800 bg-slate-900 p-3 lg:static lg:w-56 lg:shrink-0" aria-label="Thuộc tính node">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Thuộc tính node</h2>
            <button className="text-sm text-slate-400 lg:hidden" type="button" aria-label="Đóng thuộc tính node" onClick={() => setShowProperties(false)}>✕</button>
          </div>
          <label className={cell}>Node đang chọn
            <select className={fieldClass} value={selectedId} onChange={(event) => { setSelectedId(event.target.value); focusNode(byId.get(event.target.value)); }}>
              <option value="">Chọn node</option>
              {options.map((node) => <option key={node.id} value={node.id}>{node.title || scenarioTypes[node.type][0]}</option>)}
            </select>
          </label>
          {selected && (
            <>
              <label className={cell}>Tiêu đề node
                <input className={fieldClass} value={selected.title} maxLength={80} disabled={locked}
                  onChange={(event) => updateNode(selected.id, { title: event.target.value })} />
              </label>
              <label className={cell}>Mô tả
                <textarea className={fieldClass} value={selected.desc} maxLength={240} disabled={locked}
                  onChange={(event) => updateNode(selected.id, { desc: event.target.value })} />
              </label>
              {selected.type !== 'STOP' && <label className={cell}>Nối tới
                <select className={fieldClass} value={scenario.edges.find(({ from }) => from === selected.id)?.to ?? ''} disabled={locked}
                  onChange={(event) => connect(selected.id, event.target.value)}>
                  <option value="">Không nối</option>
                  {options.filter((node) => node.id !== selected.id && node.type !== 'START').map((node) => <option key={node.id} value={node.id}>{node.title || scenarioTypes[node.type][0]}</option>)}
                </select>
              </label>}
            </>
          )}
        </section>}
      </div>

      <section className="shrink-0 border-t border-slate-800 bg-slate-900" aria-label="Nhật ký Dry Run">
        <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-300"
          aria-expanded={showLog} onClick={() => setShowLog((value) => !value)}>
          <Terminal size={15} className="text-green-400" aria-hidden="true" /> Nhật ký Dry Run
          <span className="ml-auto">{showLog ? 'Thu gọn' : 'Mở rộng'}</span>
        </button>
        {showLog && <div className="max-h-32 space-y-2 overflow-auto border-t border-slate-800 px-3 py-2">
        <p className="text-sm text-slate-300" role="status">
          {active ? 'Đang chạy: ' + active.title : run?.cancelled ? 'Đã dừng Dry Run.' : run ? 'Đã hoàn thành Dry Run.' : 'Chưa chạy mô phỏng.'}
        </p>
        {waiting && <button className={primaryClass} onClick={() => advance(run)}>Xác nhận và tiếp tục</button>}
        {run?.trace.length > 0 && <ol start={Math.max(1, run.trace.length - 149)} className="max-h-64 list-decimal space-y-1 overflow-auto rounded-lg bg-slate-950 py-3 pl-8 pr-3 text-sm">
          {run.trace.slice(-150).map(({ id, title, detail }) => <li key={id}><strong>{title}</strong> · {detail}</li>)}
        </ol>}
        {run?.trace.length > 150 && <p className="text-xs text-slate-400">Hiển thị 150 bước gần nhất trên tổng {run.trace.length} bước.</p>}
        </div>}
      </section>
    </div>
  );
}





