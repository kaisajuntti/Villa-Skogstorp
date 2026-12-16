// Lager: the three floor plans on top of each other, two modes:
//  Jämför  – read-only, all three as coloured outlines (per plan: on/off, strength, colour, object kinds); the "huvudplan" is
//            just drawn last/strongest by default. Pan + zoom.
//  Redigera – the huvudplan is the full planner (as everywhere else), the other two are drawn under it.
// Offsets between the floors' coordinate systems are saved (space:layers) and can be nudged.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { storage, planKey } from "../storage.js";
import { buildPlanSvg } from "../planner/planSvg.js";
import { wallWidthLabels } from "../planner/geom.js";
import RoomPlanner from "../planner/RoomPlanner.jsx";

const UI_KEY = "vs:v1:ui:layers";
const PLANS = [["u-k-hela", "Källare", "#2F6FB0"], ["u-p1-hela", "Plan 1", "#2E8B57"], ["u-p2-hela", "Plan 2", "#C0392B"]];
// Start offsets (plan mm → common frame, common = plan − off). Rule from the K drawings (owner 2026-12-16): the INSIDE faces of the
// tillbyggnad's outer walls are one plane through all floors (källare 375 mm wall, upper floors 288–292 mm → outsides step in).
// Fitted on those inner faces: width 3600 / length 10720 both, shifts K→P1 (−116,−92,5), P1→P2 (−2213,−97).
const DEF_OFF = { "u-k-hela": [2455, 2], "u-p1-hela": [2339, -90], "u-p2-hela": [126, -187] };
const KINDS = [["walls", "Väggar"], ["ops", "Öppningar"], ["stairs", "Trappor"], ["items", "Objekt"], ["dims", "Mått"], ["ww", "Väggbredd"]];
const COLORS = ["#2F6FB0", "#2E8B57", "#C0392B", "#8E44AD", "#D68910", "#33312E"];
const isStair = (it) => !!it.stair || /^trappa/.test(it.id || "");

function loadUi() { try { return JSON.parse(localStorage.getItem(UI_KEY) || "null") || {}; } catch { return {}; } }

function usePlans(reloadKey) {
  const [plans, setPlans] = useState({});
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const out = {};
      for (const [id] of PLANS) { try { const r = await storage.get(planKey(id)); out[id] = r?.value ? JSON.parse(r.value) : null; } catch { out[id] = null; } }
      if (alive) setPlans(out);
    };
    load();
    const t1 = setTimeout(load, 900); // after the planner's debounced save
    window.addEventListener("vs-sync", load);
    return () => { alive = false; clearTimeout(t1); window.removeEventListener("vs-sync", load); };
  }, [reloadKey]);
  return plans;
}

// Plan → line-drawing markup in one colour (no fills), only the chosen object kinds. Returns { body, vb:[x,y,w,h] } (plan mm).
function layerParts(plan, st, color, fid) {
  if (!plan?.room) return null;
  const kinds = st.kinds || { walls: true, ops: true, stairs: true };
  const items = (plan.items || []).filter((it) => (isStair(it) ? kinds.stairs : kinds.items));
  const svg = buildPlanSvg({ ...plan, items, walls: kinds.walls ? plan.walls || [] : [], openings: kinds.walls && kinds.ops ? plan.openings || [] : [],
    dims: kinds.dims ? plan.dims || [] : [], comments: [], areas: [], embedBg: false, inst: null });
  const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1]?.split(/\s+/).map(Number) || [0, 0, 1, 1];
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  let body = inner.replace(/#33312E/gi, color).replace(/#5A7A8C/gi, color).replace(/#E4EAED/gi, "none").replace(/#FAF8F3/gi, "none");
  // wall widths (mm) as text in the plan's colour – added after the outline filter so thin text strokes survive
  const ww = kinds.ww && kinds.walls ? wallWidthLabels(plan.walls || [], kinds.ops ? plan.openings || [] : []).map((l) =>
    `<text x="${l.x}" y="${l.y}" transform="rotate(${l.ang} ${l.x} ${l.y})" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace,Menlo,monospace" font-size="${l.size}" fill="${color}">${l.text}</text>`).join("") : "";
  if (st.outline === false) return { body: body + ww, vb };
  // outline only: the shape minus itself eroded 12 mm (thin lines survive as they are)
  return { body: `<filter id="${fid}"><feMorphology in="SourceAlpha" operator="erode" radius="12" result="e"/><feComposite in="SourceGraphic" in2="e" operator="out"/></filter><g filter="url(#${fid})">${body}</g>${ww}`, vb };
}

// Read-only pan/zoom viewer (drag = pan, wheel / pinch = zoom).
function PanZoom({ markup, bounds }) {
  const ref = useRef(null), ptr = useRef(new Map()), last = useRef(null);
  const [v, setV] = useState(null);
  const vb = v || bounds;
  const map = () => {
    const r = ref.current.getBoundingClientRect(), s = Math.min(r.width / vb.w, r.height / vb.h);
    return { r, s, ox: (r.width - vb.w * s) / 2, oy: (r.height - vb.h * s) / 2 };
  };
  const zoomAt = (cx, cy, k) => {
    const { r, s, ox, oy } = map();
    const px = vb.x + (cx - r.left - ox) / s, py = vb.y + (cy - r.top - oy) / s;
    setV({ x: px - (px - vb.x) * k, y: py - (py - vb.y) * k, w: vb.w * k, h: vb.h * k });
  };
  const down = (e) => { ref.current.setPointerCapture(e.pointerId); ptr.current.set(e.pointerId, [e.clientX, e.clientY]); last.current = null; };
  const move = (e) => {
    if (!ptr.current.has(e.pointerId)) return;
    const prev = ptr.current.get(e.pointerId); ptr.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pts = [...ptr.current.values()];
    if (pts.length === 1) {
      const { s } = map();
      setV({ ...vb, x: vb.x - (e.clientX - prev[0]) / s, y: vb.y - (e.clientY - prev[1]) / s });
    } else if (pts.length === 2) {
      const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      if (last.current) zoomAt((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2, last.current / d);
      last.current = d;
    }
  };
  const up = (e) => { ptr.current.delete(e.pointerId); last.current = null; };
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const onWheel = (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.15 : 1 / 1.15); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  return (
    <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
      <div style={{ position: "absolute", right: 10, top: 10, display: "flex", flexDirection: "column", gap: 6, zIndex: 2 }}>
        {[["+", 1 / 1.4], ["−", 1.4]].map(([l, k]) => <button key={l} style={{ background: "#fff", border: "1.5px solid #33312E", borderRadius: 8, width: 40, height: 40, fontSize: 18 }}
          onClick={() => { const r = ref.current.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, k); }}>{l}</button>)}
        <button style={{ background: "#fff", border: "1.5px solid #33312E", borderRadius: 8, width: 40, height: 40, fontSize: 14 }} onClick={() => setV(null)}>⤢</button>
      </div>
      <svg ref={ref} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: "100%", height: "100%", display: "block", touchAction: "none", background: "#FAF8F3" }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <g dangerouslySetInnerHTML={{ __html: markup }} />
      </svg>
    </div>
  );
}

// Walls of a plan as axis-aligned faces in main coordinates: [coord, lo, hi]
function faceLists(plan, dx, dy) {
  const V = [], H = [];
  for (const w of plan?.walls || []) {
    if (w.sep) continue;
    const t = (w.w ?? 200) / 2;
    for (let i = 0; i < w.pts.length - 1; i++) {
      const a = w.pts[i], b = w.pts[i + 1];
      if (Math.abs(a[0] - b[0]) < 1 && Math.abs(b[1] - a[1]) > 800) { const x = a[0] + dx, lo = Math.min(a[1], b[1]) + dy, hi = Math.max(a[1], b[1]) + dy; V.push([x - t, lo, hi], [x + t, lo, hi]); }
      if (Math.abs(a[1] - b[1]) < 1 && Math.abs(b[0] - a[0]) > 800) { const y = a[1] + dy, lo = Math.min(a[0], b[0]) + dx, hi = Math.max(a[0], b[0]) + dx; H.push([y - t, lo, hi], [y + t, lo, hi]); }
    }
  }
  return { V, H };
}
// Shift (mm) that lines the ghost's wall faces up with the main plan's: the biggest cluster of near face distances.
function bestShift(A, B, range = 400) {
  const ds = [];
  for (const [c, lo, hi] of A) for (const [c2, lo2, hi2] of B) {
    if (Math.min(hi, hi2) - Math.max(lo, lo2) < 500) continue;
    const d = c2 - c; if (Math.abs(d) <= range) ds.push(d);
  }
  if (!ds.length) return null;
  let best = null;
  for (const d0 of ds) { const near = ds.filter((d) => Math.abs(d - d0) <= 6); if (!best || near.length > best.n) best = { n: near.length, d: near.reduce((a, b) => a + b, 0) / near.length }; }
  return { d: Math.round(best.d), n: best.n, of: A.length };
}

export default function FloorLayers({ floorPlanId }) {
  const [space, setSpace] = useSpace("layers");
  const [ui, setUiState] = useState(loadUi);
  const [autoMsg, setAutoMsg] = useState({});
  const setUi = (fn) => setUiState((u) => { const n = fn(u); try { localStorage.setItem(UI_KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const main = ui.main || floorPlanId || "u-p1-hela";
  const mode = ui.mode || "compare";
  const plans = usePlans(main);
  const off = { ...DEF_OFF, ...(space?.off || {}) };
  const setOff = (id, v) => canEdit() && setSpace({ off: { ...(space?.off || {}), [id]: v } });
  const st = (id) => ({ on: true, op: id === main ? 1 : 0.6, color: PLANS.find((p) => p[0] === id)[2], kinds: { walls: true, ops: true, stairs: true }, ...(ui.p?.[id] || {}) });
  const setSt = (id, patch) => setUi((u) => ({ ...u, p: { ...(u.p || {}), [id]: { ...st(id), ...patch } } }));

  // edit mode: the other plans as markup under the planner (translated into the main plan's coordinates)
  const ghosts = useMemo(() => (mode !== "edit" ? "" : PLANS.filter(([id]) => id !== main).map(([id]) => {
    const s = st(id), parts = s.on && plans[id] ? layerParts(plans[id], s, s.color, "vsgo-" + id) : null;
    if (!parts) return "";
    return `<g opacity="${s.op}" transform="translate(${off[main][0] - off[id][0]} ${off[main][1] - off[id][1]})">${parts.body}</g>`;
  }).join("")), [plans, main, mode, ui, space]); // eslint-disable-line react-hooks/exhaustive-deps
  // compare mode: all three in the common frame (common = plan − off), the main plan last (on top)
  const cmp = useMemo(() => {
    if (mode !== "compare") return null;
    let md = "", x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [id] of [...PLANS.filter(([i]) => i !== main), PLANS.find(([i]) => i === main)]) {
      const s = st(id), parts = s.on && plans[id] ? layerParts(plans[id], s, s.color, "vsgc-" + id) : null;
      if (!parts) continue;
      md += `<g opacity="${s.op}" transform="translate(${-off[id][0]} ${-off[id][1]})">${parts.body}</g>`;
      const [x, y, w, h] = parts.vb;
      x0 = Math.min(x0, x - off[id][0]); y0 = Math.min(y0, y - off[id][1]); x1 = Math.max(x1, x + w - off[id][0]); y1 = Math.max(y1, y + h - off[id][1]);
    }
    return md ? { markup: md, bounds: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } } : null;
  }, [plans, main, mode, ui, space]); // eslint-disable-line react-hooks/exhaustive-deps

  if (space === null) return <p className="sub">Laddar …</p>;
  const auto = (id) => {
    const pm = plans[main], pg = plans[id];
    if (!pm || !pg) return;
    const M = faceLists(pm, 0, 0), G = faceLists(pg, off[main][0] - off[id][0], off[main][1] - off[id][1]);
    const ok = (r) => r && r.n >= 4 && r.n / r.of >= 0.35; // too few matching faces = not reliable (e.g. källaren's own layout)
    const sx = bestShift(G.V, M.V), sy = bestShift(G.H, M.H);
    const o = [...off[id]];
    if (ok(sx)) o[0] -= sx.d;
    if (ok(sy)) o[1] -= sy.d;
    if (ok(sx) || ok(sy)) setOff(id, o);
    const part = (r, l) => (ok(r) ? `${l} ${-r.d} mm (${r.n} av ${r.of} väggytor passar)` : `${l}: osäkert (${r ? r.n : 0} av ${r ? r.of : 0} passar) – ej ändrat`);
    setAutoMsg((m) => ({ ...m, [id]: `${part(sx, "x")} · ${part(sy, "y")}` }));
  };
  const nudge = (id, ax, d) => { const o = [...off[id]]; o[ax] += d; setOff(id, o); };
  const field = { width: 66, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, padding: 4, border: "1.5px solid #33312E", borderRadius: 6 };

  return (
    <div>
      <div className="card" style={{ margin: "0 0 8px", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className={"btn small" + (mode === "compare" ? " primary" : "")} onClick={() => setUi((u) => ({ ...u, mode: "compare" }))}>Jämför</button>
          <button className={"btn small" + (mode === "edit" ? " primary" : "")} onClick={() => setUi((u) => ({ ...u, mode: "edit" }))}>✏️ Redigera</button>
          <b style={{ fontSize: 13, marginLeft: 10 }}>Huvudplan{mode === "edit" ? " (redigeras)" : " (överst)"}:</b>
          {PLANS.map(([id, name]) => <button key={id} className={"btn small" + (id === main ? " primary" : "")} onClick={() => setUi((u) => ({ ...u, main: id }))}>{name}</button>)}
        </div>
        {PLANS.map(([id, name]) => {
          const s = st(id), isMain = id === main, full = mode === "compare" || !isMain;
          return (
            <div key={id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13, borderTop: "1px solid #E7E1D6", paddingTop: 6 }}>
              <label style={{ display: "flex", gap: 4, alignItems: "center", fontWeight: 600 }}>
                {mode === "edit" && isMain ? null : <input type="checkbox" checked={s.on} onChange={(e) => setSt(id, { on: e.target.checked })} />}{name}{isMain ? " ★" : ""}</label>
              <label style={{ display: "flex", gap: 4, alignItems: "center" }}>Styrka
                <input type="range" min="0.1" max="1" step="0.05" value={s.op} onChange={(e) => setSt(id, { op: parseFloat(e.target.value) })} /></label>
              {full && <>
              <span style={{ display: "flex", gap: 3 }}>{COLORS.map((c) => <button key={c} onClick={() => setSt(id, { color: c })} aria-label={c}
                style={{ width: 22, height: 22, borderRadius: 11, background: c, border: s.color === c ? "3px solid #33312E" : "1px solid #aaa", padding: 0 }} />)}</span>
              <label style={{ display: "flex", gap: 3, alignItems: "center" }}><input type="checkbox" checked={s.outline !== false} onChange={(e) => setSt(id, { outline: e.target.checked })} />Kontur</label>
              {KINDS.map(([k, l]) => <label key={k} style={{ display: "flex", gap: 3, alignItems: "center", opacity: k === "ops" && !s.kinds.walls ? 0.4 : 1 }}>
                <input type="checkbox" checked={!!s.kinds[k]} onChange={(e) => setSt(id, { kinds: { ...s.kinds, [k]: e.target.checked } })} />{l}</label>)}
              </>}
              {!isMain && (
              <span style={{ display: "flex", gap: 4, alignItems: "center", marginLeft: "auto" }}>
                <button className="btn small" onClick={() => auto(id)} title="Passa väggytorna mot huvudplanen">Auto-justera</button>
                <span style={{ color: "#7A756E" }}>Förskjutning</span>
                {[0, 1].map((ax) => (
                  <label key={ax} style={{ display: "flex", gap: 2, alignItems: "center" }}>{ax ? "Y" : "X"}
                    <button className="btn small" onClick={() => nudge(id, ax, -10)}>−</button>
                    <input key={off[id][ax]} type="number" step="1" defaultValue={off[id][ax]} style={field}
                      onBlur={(e) => { const v = parseFloat(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v !== off[id][ax]) { const o = [...off[id]]; o[ax] = v; setOff(id, o); } }}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                    <button className="btn small" onClick={() => nudge(id, ax, 10)}>+</button>
                  </label>))}
              </span>)}
              {autoMsg[id] && <div style={{ flexBasis: "100%", fontSize: 12, color: "#7A756E" }}>{autoMsg[id]}</div>}
            </div>);
        })}
        <div style={{ fontSize: 12, color: "#7A756E" }}>{mode === "compare"
          ? "Jämför: alla tre ritas som konturer, huvudplanen överst. Dra för att panorera, nyp/rulla för att zooma. Välj ✏️ Redigera för att ändra huvudplanen."
          : "Redigera: huvudplanen är den vanliga planern, de andra ritas under. Förskjutningen (mm) flyttar den andra våningens ritning och sparas."}</div>
      </div>
      <div style={{ height: "calc(100vh - 360px)", minHeight: 520, display: "flex", flexDirection: "column", border: "1px solid #E7E1D6", borderRadius: 8, overflow: "hidden" }}>
        {mode === "edit"
          ? <RoomPlanner key={main} storageKey={planKey(main)} title={PLANS.find((p) => p[0] === main)[1].toUpperCase() + " + LAGER"} ghosts={ghosts} svgOpacity={st(main).op} />
          : cmp ? <PanZoom key={main} markup={cmp.markup} bounds={cmp.bounds} /> : <p className="sub" style={{ padding: 12 }}>Laddar planerna …</p>}
      </div>
    </div>
  );
}
