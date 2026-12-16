// Lager: the three floor plans on top of each other. One plan is the editable "huvudplan" (the full planner),
// the others are drawn under it as thin coloured lines (per plan: on/off, strength, colour, and which kinds of
// objects show). Offsets between the floors' coordinate systems are saved (space:layers) and can be nudged.
import { useEffect, useMemo, useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { storage, planKey } from "../storage.js";
import { buildPlanSvg } from "../planner/planSvg.js";
import RoomPlanner from "../planner/RoomPlanner.jsx";

const UI_KEY = "vs:v1:ui:layers";
const PLANS = [["u-k-hela", "Källare", "#2F6FB0"], ["u-p1-hela", "Plan 1", "#2E8B57"], ["u-p2-hela", "Plan 2", "#C0392B"]];
// plan-x/y of the same spot in the sectional drawing: plan 1 = owner x + 2249, källare + 2455, plan 2 = plan 1 − 2212 (y −98)
const DEF_OFF = { "u-k-hela": [2455, 2], "u-p1-hela": [2249, 0], "u-p2-hela": [37, -98] };
const KINDS = [["walls", "Väggar"], ["ops", "Öppningar"], ["stairs", "Trappor"], ["items", "Objekt"], ["dims", "Mått"]];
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

// Plan → line-drawing markup in one colour (no fills), only the chosen object kinds.
function ghostMarkup(plan, st, color) {
  if (!plan?.room) return "";
  const kinds = st.kinds || { walls: true, ops: true, stairs: true };
  const items = (plan.items || []).filter((it) => (isStair(it) ? kinds.stairs : kinds.items));
  const svg = buildPlanSvg({ ...plan, items, walls: kinds.walls ? plan.walls || [] : [], openings: kinds.walls && kinds.ops ? plan.openings || [] : [],
    dims: kinds.dims ? plan.dims || [] : [], comments: [], areas: [], embedBg: false, inst: null });
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  return inner.replace(/#33312E/gi, color).replace(/#5A7A8C/gi, color).replace(/#E4EAED/gi, "none").replace(/#FAF8F3/gi, "none");
}

export default function FloorLayers({ floorPlanId }) {
  const [space, setSpace] = useSpace("layers");
  const [ui, setUiState] = useState(loadUi);
  const setUi = (fn) => setUiState((u) => { const n = fn(u); try { localStorage.setItem(UI_KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const main = ui.main || floorPlanId || "u-p1-hela";
  const plans = usePlans(main);
  const off = { ...DEF_OFF, ...(space?.off || {}) };
  const setOff = (id, v) => canEdit() && setSpace({ off: { ...(space?.off || {}), [id]: v } });
  const st = (id) => ({ on: id !== main, op: 0.6, color: PLANS.find((p) => p[0] === id)[2], kinds: { walls: true, ops: true, stairs: true }, ...(ui.p?.[id] || {}) });
  const setSt = (id, patch) => setUi((u) => ({ ...u, p: { ...(u.p || {}), [id]: { ...st(id), ...patch } } }));

  const ghosts = useMemo(() => PLANS.filter(([id]) => id !== main).map(([id]) => {
    const s = st(id);
    if (!s.on || !plans[id]) return "";
    const dx = off[id][0] * -1 + off[main][0], dy = off[id][1] * -1 + off[main][1];
    return `<g opacity="${s.op}" transform="translate(${dx} ${dy})">${ghostMarkup(plans[id], s, s.color)}</g>`;
  }).join(""), [plans, main, ui, space]); // eslint-disable-line react-hooks/exhaustive-deps

  if (space === null) return <p className="sub">Laddar …</p>;
  const nudge = (id, ax, d) => { const o = [...off[id]]; o[ax] += d; setOff(id, o); };
  const field = { width: 66, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, padding: 4, border: "1.5px solid #33312E", borderRadius: 6 };

  return (
    <div>
      <div className="card" style={{ margin: "0 0 8px", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ fontSize: 13 }}>Huvudplan (redigeras):</b>
          {PLANS.map(([id, name]) => <button key={id} className={"btn small" + (id === main ? " primary" : "")} onClick={() => setUi((u) => ({ ...u, main: id }))}>{name}</button>)}
        </div>
        {PLANS.filter(([id]) => id !== main).map(([id, name]) => {
          const s = st(id);
          return (
            <div key={id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13, borderTop: "1px solid #E7E1D6", paddingTop: 6 }}>
              <label style={{ display: "flex", gap: 4, alignItems: "center", fontWeight: 600 }}><input type="checkbox" checked={s.on} onChange={(e) => setSt(id, { on: e.target.checked })} />{name}</label>
              <label style={{ display: "flex", gap: 4, alignItems: "center" }}>Styrka
                <input type="range" min="0.1" max="1" step="0.05" value={s.op} onChange={(e) => setSt(id, { op: parseFloat(e.target.value) })} /></label>
              <span style={{ display: "flex", gap: 3 }}>{COLORS.map((c) => <button key={c} onClick={() => setSt(id, { color: c })} aria-label={c}
                style={{ width: 22, height: 22, borderRadius: 11, background: c, border: s.color === c ? "3px solid #33312E" : "1px solid #aaa", padding: 0 }} />)}</span>
              {KINDS.map(([k, l]) => <label key={k} style={{ display: "flex", gap: 3, alignItems: "center", opacity: k === "ops" && !s.kinds.walls ? 0.4 : 1 }}>
                <input type="checkbox" checked={!!s.kinds[k]} onChange={(e) => setSt(id, { kinds: { ...s.kinds, [k]: e.target.checked } })} />{l}</label>)}
              <span style={{ display: "flex", gap: 4, alignItems: "center", marginLeft: "auto" }}>
                <span style={{ color: "#7A756E" }}>Förskjutning</span>
                {[0, 1].map((ax) => (
                  <label key={ax} style={{ display: "flex", gap: 2, alignItems: "center" }}>{ax ? "Y" : "X"}
                    <button className="btn small" onClick={() => nudge(id, ax, -10)}>−</button>
                    <input key={off[id][ax]} type="number" step="1" defaultValue={off[id][ax]} style={field}
                      onBlur={(e) => { const v = parseFloat(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v !== off[id][ax]) { const o = [...off[id]]; o[ax] = v; setOff(id, o); } }}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                    <button className="btn small" onClick={() => nudge(id, ax, 10)}>+</button>
                  </label>))}
              </span>
            </div>);
        })}
        <div style={{ fontSize: 12, color: "#7A756E" }}>Huvudplanen går att redigera som vanligt. Förskjutningen flyttar den andra våningens ritning (mm) så att väggar och trappor hamnar rätt mot varandra – och sparas.</div>
      </div>
      <div style={{ height: "calc(100vh - 330px)", minHeight: 520, display: "flex", flexDirection: "column", border: "1px solid #E7E1D6", borderRadius: 8, overflow: "hidden" }}>
        <RoomPlanner key={main} storageKey={planKey(main)} title={PLANS.find((p) => p[0] === main)[1].toUpperCase() + " + LAGER"} ghosts={ghosts} />
      </div>
    </div>
  );
}
