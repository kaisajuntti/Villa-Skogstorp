// Trappor – steg 1: bara blocken (Tillbyggnad | Trapphall | Entré) och våningarna (källare, plan 1, plan 2).
// Alla mått i planritningarnas x (mm). Record space:stairs.sec = { xW, xTB, xTE, xE, H1, H2, t, kt }.
import { useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { SECTION_DEFAULTS, normSection, sectionSvg } from "../planner/stairSection.js";

const XF = [
  ["xE", "Entré – östra kant", "mm (plan-x)"],
  ["xTE", "Gräns trapphall | entré", "mm (plan-x)"],
  ["xTB", "Gräns tillbyggnad | trapphall", "mm (plan-x)"],
  ["xW", "Tillbyggnad – västra ytterkant", "mm (plan-x)"],
  ["wW", "Tillbyggnad – västvägg, tjocklek", "mm"],
  ["wTB", "Vägg mot trapphallen, tjocklek", "mm"],
];
const HF = [
  ["H1", "Källargolv → plan 1-golv", "mm"],
  ["H2", "Plan 1-golv → plan 2-golv", "mm"],
  ["t", "Bjälklag plan 1/plan 2, tjocklek", "mm"],
  ["kt", "Källarplatta, tjocklek", "mm"],
];

export default function Stairs() {
  const ro = !canEdit();
  const [zoom, setZoom] = useState(1);
  const [space, update] = useSpace("stairs");
  if (!space) return <div className="page"><p className="sub">Laddar …</p></div>;
  const raw = space.sec || {};
  const sec = normSection(raw);
  const mirror = space.mirror !== false;
  const setSec = (k, v) => update({ sec: { ...raw, [k]: v } });
  const field = ([k, label, unit]) => (
    <label key={k} style={{ display: "contents" }}>
      <span style={{ fontSize: 13 }}>{label} ({unit})</span>
      <input disabled={ro} inputMode="decimal" value={raw[k] ?? SECTION_DEFAULTS[k]} onChange={(e) => setSec(k, e.target.value)} style={{ width: 90 }} />
    </label>
  );
  return (
    <div className="page wide">
      <h1>Trappor – sektion (steg 1: block och golv)</h1>
      <p className="sub">Bara strukturen: tre block i sidled (<b>Tillbyggnad · Trapphall · Entré</b>) och tre våningar. Plan 1 och källare har helt golv. Plan 2 har golv över tillbyggnaden och entrén men <b>inget golv över trapphallen</b>. Trappor läggs till när måtten sitter.</p>
      <div style={{ display: "flex", gap: 6, margin: "6px 0", alignItems: "center", flexWrap: "wrap" }}>
        <button onClick={() => setZoom((z) => Math.max(1, z / 1.4))}>−</button>
        <button onClick={() => setZoom((z) => Math.min(6, z * 1.4))}>+</button>
        <button onClick={() => setZoom(1)}>Hela</button>
        <label style={{ fontSize: 13, marginLeft: 8 }}><input type="checkbox" disabled={ro} checked={mirror} onChange={(e) => update({ mirror: e.target.checked })} /> Entrén till vänster (sedd från norr)</label>
      </div>
      <div style={{ overflow: "auto", WebkitOverflowScrolling: "touch", border: "1px solid #ddd" }}>
        <div style={{ width: zoom * 100 + "%", minWidth: zoom * 100 + "%" }} dangerouslySetInnerHTML={{ __html: sectionSvg(sec, mirror) }} />
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 12 }}>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Sidled (x, som i planritningarna)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{XF.map(field)}</div>
          <p className="sub" style={{ marginBottom: 0 }}>Från planritningen (plan 1): tillbyggnaden är väggarna a15n (mitt 2 566, 292 tjock) och a16 (mitt 6 455, 288 tjock) = 2 420–6 599 ute, 2 712–6 311 = 3 599 inne. Trapphallen 6 599–10 714 (4 115), entrén 10 714–13 355.</p>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Höjd</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{HF.map(field)}</div>
        </div>
      </div>
    </div>
  );
}
