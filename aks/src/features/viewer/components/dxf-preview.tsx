"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { Point2 } from "../../../lib/aks/structural/model";
import type { DxfReconstruction } from "../../../lib/aks/structural/sections/dxf-import";
import type { DxfSegment } from "../../../lib/aks/structural/sections/dxf-geometry";
import { getDxfCopy } from "../dxf-copy";

const button = "gg-btn gg-btn--secondary";
type View = { x: number; y: number; zoom: number };
const initial: View = { x: 0, y: 0, zoom: 1 };
const segmentPath = (a: Point2, b: Point2) => `M ${a[0]} ${-a[1]} L ${b[0]} ${-b[1]}`;
const loopPath = (points: readonly Point2[]) =>
  points.map(([y, z], index) => `${index === 0 ? "M" : "L"} ${y} ${-z}`).join(" ") + " Z";

export function DxfPreview({ result, selected, inspect }: {
  result: DxfReconstruction;
  selected?: string;
  inspect: (id: string) => void;
}) {
  const { locale } = useI18n();
  const { copy: c } = getDxfCopy(locale);
  const gridId = useId();
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);
  const [view, setView] = useState(initial);
  const [grid, setGrid] = useState(true);
  const [mode, setMode] = useState<"raw" | "reconstructed" | "diagnostics">("raw");
  const [hit, setHit] = useState<{ segment: DxfSegment; vertex?: Point2 }>();
  const selectedSegments = result.segments.filter(({ entityId }) => entityId === selected);
  const picked = hit && selectedSegments.includes(hit.segment) ? hit : undefined;
  const segment = picked?.segment ?? selectedSegments[0];
  const vertex = picked?.vertex;
  const computed = useMemo(() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const { a, b } of result.segments) {
      minX = Math.min(minX, a[0], b[0]);
      minY = Math.min(minY, -a[1], -b[1]);
      maxX = Math.max(maxX, a[0], b[0]);
      maxY = Math.max(maxY, -a[1], -b[1]);
    }
    if (!Number.isFinite(minX)) return { center: [0, 0], span: 1, raw: "", loops: "" };
    return {
      center: [(minX + maxX) / 2, (minY + maxY) / 2], span: Math.max(maxX - minX, maxY - minY, 1e-9),
      raw: result.segments.map(({ a, b }) => segmentPath(a, b)).join(" "),
      loops: result.topology?.loops.map(loopPath).join(" ") ?? "",
    };
  }, [result]);
  const w = computed.span * 1.4 / view.zoom, h = w * .76;
  const x = computed.center[0] - w / 2 + view.x, y = computed.center[1] - h / 2 + view.y;
  const increment = 10 ** Math.round(Math.log10(w / 10));
  function zoom(multiplier: number) {
    setView((previous) => ({ ...previous, zoom: Math.min(40, Math.max(.25, previous.zoom * multiplier)) }));
  }
  function pan(dx: number, dy: number) {
    setView((previous) => ({ ...previous, x: previous.x + dx * w / 6, y: previous.y + dy * h / 6 }));
  }
  function selectAt(clientX: number, clientY: number) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    let segment: DxfSegment | undefined;
    let vertexHit: { segment: DxfSegment; vertex: Point2 } | undefined;
    let nearest = 8 / Math.abs(matrix.a);
    let nearestVertex = 6 / Math.abs(matrix.a);
    for (const candidate of result.segments) {
      const { a, b } = candidate;
      for (const vertex of [a, b]) {
        const distance = Math.hypot(p.x - vertex[0], p.y + vertex[1]);
        if (distance < nearestVertex) {
          nearestVertex = distance;
          vertexHit = { segment: candidate, vertex };
        }
      }
      const u = b[0] - a[0], v = a[1] - b[1];
      const t = u || v ? Math.min(1, Math.max(0, ((p.x - a[0]) * u + (p.y + a[1]) * v) / (u*u + v*v))) : 0;
      const distance = Math.hypot(p.x - (a[0] + t*u), p.y - (-a[1] + t*v));
      if (distance < nearest) { nearest = distance; segment = candidate; }
    }
    const target = vertexHit ?? (segment && { segment });
    if (target) {
      setHit(target);
      inspect(target.segment.entityId);
    }
  }
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 });
  const formatPoint = (point: Point2) => point.map((coordinate) => number.format(coordinate * 1000)).join(" · ") + " mm";
  // Marker radii and line widths stay screen-sized as the geometry is zoomed.
  const marker = w / 140;
  const problems = result.diagnostics.filter(({ severity }) => severity === "error");
  return <div className="aks-dxf-preview">
    <div className="aks-section-actions">
      {(["raw", "reconstructed", "diagnostics"] as const).map((key) =>
        <button key={key} className={button} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>{c[key]}</button>)}
    </div>
    <svg ref={svg} viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={c[mode]} data-aks-dxf-preview
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        const matrix = event.currentTarget.getScreenCTM();
        if (!start || !matrix) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (Math.hypot(dx, dy) > 3) start.moved = true;
        if (start.moved) setView({ ...start.view, x: start.view.x - dx / matrix.a, y: start.view.y - dy / matrix.d });
      }}
      onPointerUp={(event) => {
        if (drag.current && !drag.current.moved) selectAt(event.clientX, event.clientY);
        drag.current = null;
      }}
      onPointerCancel={() => { drag.current = null; }}>
      {grid && <>
        <defs><pattern id={gridId} width={increment} height={increment} patternUnits="userSpaceOnUse">
          <path d={`M 0 ${increment} V 0 H ${increment}`} className="aks-dxf-gridline" vectorEffect="non-scaling-stroke" />
        </pattern></defs>
        <rect x={x} y={y} width={w} height={h} fill={`url(#${gridId})`} />
      </>}
      <path d={mode === "reconstructed" && computed.loops ? computed.loops : computed.raw}
        className={mode === "reconstructed" ? "aks-dxf-loop" : "aks-dxf-line"} vectorEffect="non-scaling-stroke" />
      <path d={(picked ? [picked.segment] : selectedSegments).map(({ a, b }) => segmentPath(a, b)).join(" ")}
        className="aks-dxf-highlight" vectorEffect="non-scaling-stroke" />
      {segment && (vertex ? [vertex] : [segment.a, segment.b]).map(([y, z], index) =>
        <circle key={index} cx={y} cy={-z} r={marker} className="aks-dxf-vertex" />)}
      {mode !== "reconstructed" && problems.flatMap(({ points, code }, index) =>
        (points ?? []).slice(0, 96).map(([y, z], i) => <circle key={index + "-" + i}
          className={code === "open-contour" || code === "ambiguous-endpoint" ? "aks-dxf-gap" : "aks-dxf-error"} cx={y} cy={-z} r={marker} />))}
      {mode !== "reconstructed" && result.topology?.gaps.slice(0, 96).map(({ ends: [a, b] }, index) =>
        <path key={index} d={segmentPath(a, b)} className="aks-dxf-gap-line" vectorEffect="non-scaling-stroke" />)}
      {result.plane && <circle cx={result.plane.originalOrigin[0]} cy={-result.plane.originalOrigin[1]} r={marker * .8}
        className="aks-dxf-origin" vectorEffect="non-scaling-stroke" />}
    </svg>
    <div className="aks-section-actions">
      <button type="button" className={button} onClick={() => setView(initial)}>{c.fit}</button>
      <button type="button" className={button} onClick={() => zoom(1.4)} aria-label={c.zoomIn}>+</button>
      <button type="button" className={button} onClick={() => zoom(1/1.4)} aria-label={c.zoomOut}>−</button>
      <button type="button" className={button} onClick={() => pan(-1,0)} aria-label={c.west}>←</button>
      <button type="button" className={button} onClick={() => pan(1,0)} aria-label={c.east}>→</button>
      <button type="button" className={button} onClick={() => pan(0,-1)} aria-label={c.north}>↑</button>
      <button type="button" className={button} onClick={() => pan(0,1)} aria-label={c.south}>↓</button>
      <button type="button" className={button} onClick={() => setGrid(!grid)} aria-pressed={grid}>{c.grid}</button>
    </div>
    <p className="aks-section-note">{c.pan}</p>
    {segment && <p className="aks-section-note" role="status" data-aks-dxf-selection>
      {vertex ? c.vertex + " · " + formatPoint(vertex) : c.segment + " · " + formatPoint(segment.a) + " → " + formatPoint(segment.b)}
    </p>}
  </div>;
}
