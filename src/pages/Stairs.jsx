// Trappor: 2D side section for the stairs in PLAN COORDINATES (mm, as in the floor plans; west = left = lower x).
// Record space:stairs = { s1, s2, x2, x1, st, marks } (see STAIR_DEFAULTS / ANCHORS in planner/stairs.js).
import { useMemo, useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { STAIR_DEFAULTS, ANCHORS, stairCalc, stairSvg, autoDist } from "../planner/stairs.js";

const FIELDS = [
  ["H", "Våningshöjd (golv–golv)", "mm"], ["n", "Antal stigningar", "st"], ["w", "Varav lutande steg (överst)", "st"],
  ["G", "Stegdjup, raka steg", "mm"], ["wd", "Stegdjup, lutande steg (gånglinje)", "mm"],
  ["land", "Avsats överst (0 = ingen)", "mm"], ["t", "Bjälklagets tjocklek", "mm"], ["head", "Fri höjd över nosning", "mm"], ["width", "Trappbredd", "mm"],
];
const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
const r = Math.round;
const nn = (v, d) => { const x = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(x) ? x : d; };

export default function Stairs() {
  const ro = !canEdit();
  const [zoom, setZoom] = useState(1);
  const [space, update] = useSpace("stairs");
  const s1 = { ...STAIR_DEFAULTS.s1, ...(space?.s1 || {}) };
  const s2 = { ...STAIR_DEFAULTS.s2, ...(space?.s2 || {}) };
  const c1 = useMemo(() => stairCalc(s1), [JSON.stringify(s1)]);
  const c2 = useMemo(() => stairCalc(s2), [JSON.stringify(s2)]);
  const st = nn(space?.st, STAIR_DEFAULTS.st);
  const X2 = nn(space?.x2, STAIR_DEFAULTS.x2);            // trappa 2:s fot (plan-x); stigningen går västerut
  const dAuto = autoDist(c2, st, c1.head);
  const x1Auto = X2 - dAuto;                               // källartrappans topp (plan-x) tidigast
  const x1 = String(space?.x1 ?? "").trim() !== "" ? nn(space.x1, x1Auto) : x1Auto;
  const marks = space?.marks || [];
  const mirror = space?.mirror !== false; // default: sedd från norr, entrén till vänster (som ägarens skiss)
  const geo = {
    t2: X2 - c2.L,                       // trappa 2:s topp
    s1foot: x1 - c1.L,                   // källartrappans fot
    holeA: x1 - c1.L + c1.xs, holeB: x1, // hål i plan 1-golvet
    h2A: X2 - c2.L, h2B: X2 - c2.L + c2.holeLen, // hål i plan 2-golvet
  };
  const svg = useMemo(() => stairSvg([
    { c: c1, base: 0, x0: x1 - c1.L, dir: 1, up: false, label: "källare" },
    { c: c2, base: c1.H, x0: X2 - c2.L, dir: -1, up: true, label: "plan 2" },
  ], marks, ANCHORS, mirror), [c1, c2, x1, X2, mirror, JSON.stringify(marks)]);
  if (!space) return <div className="page"><p className="sub">Laddar …</p></div>;
  const set = (key, cur) => (k, v) => update({ [key]: { ...cur, [k]: v } });
  const warn = [];
  if (x1 > x1Auto + 1) warn.push(`Källartrappans topp (x ${r(x1)}) ligger ${r(x1 - x1Auto)} mm för långt åt öster: under trappa 2 blir det mindre än ${c1.head} mm fri höjd. Högst x ${r(x1Auto)}.`);
  for (const a of ANCHORS) {
    if (a.wall === "min" && geo.holeA < a.x) warn.push(`Hålet i plan 1-golvet (${r(geo.holeA)}–${r(geo.holeB)}) går ${r(a.x - geo.holeA)} mm förbi ${a.label} (x ${a.x}).`);
    if (a.wall === "max" && x1 > a.x) warn.push(`Källartrappans topp (x ${r(x1)}) ligger ${r(x1 - a.x)} mm in i ${a.label} (x ${a.x}).`);
  }
  const panel = (key, cur, c) => (
    <div className="card" style={{ flex: "1 1 320px", padding: 12 }}>
      <h3 style={{ margin: "0 0 8px" }}>{cur.name}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 6, alignItems: "center" }}>
        {FIELDS.map(([k, label, unit]) => (
          <label key={k} style={{ display: "contents" }}>
            <span style={{ fontSize: 12.5 }}>{label} ({unit})</span>
            <input disabled={ro} inputMode="decimal" value={cur[k] ?? ""} onChange={(e) => set(key, cur)(k, e.target.value)} style={{ width: 80 }} />
          </label>
        ))}
      </div>
      <table style={{ marginTop: 10, fontSize: 13, fontFamily: "ui-monospace, monospace" }}>
        <tbody>
          <tr><td>Stigning (steghöjd)</td><td>{f1(c.R)} mm</td><td>{c.ok.riser ? "✓" : "⚠ 120–190"}</td></tr>
          <tr><td>Raka steg</td><td>{c.straight} × {c.G}</td><td>{c.ok.tread ? "✓" : "⚠ ≥ 230"}</td></tr>
          <tr><td>Lutande steg</td><td>{c.w} × {c.wd}</td><td></td></tr>
          <tr><td>2·stigning + stegdjup</td><td>{f1(c.twoRG)} mm</td><td>{c.ok.rule ? "✓ (570–660)" : "⚠ bekvämt 600–640"}</td></tr>
          <tr><td>Lutning (raka delen)</td><td>{f1(c.angle)}°</td><td>{c.angle <= 38 ? "✓" : "⚠ brant"}</td></tr>
          <tr><td>Lopp (längd i plan)</td><td>{r(c.L)} mm</td><td></td></tr>
          <tr><td>Hål i bjälklaget</td><td>{r(c.holeLen)} mm</td><td>fri höjd {c.head}</td></tr>
        </tbody>
      </table>
    </div>
  );
  const row = (label, val, note) => <tr><td style={{ paddingRight: 14 }}>{label}</td><td style={{ textAlign: "right", paddingRight: 14 }}><b>{r(val)}</b></td><td className="sub" style={{ margin: 0 }}>{note || ""}</td></tr>;
  return (
    <div className="page wide">
      <h1>Trappor – sektion</h1>
      <p className="sub">Sidovy i <b>planritningarnas mått</b> (x i mm som i planen; väst är till höger när entrén ligger till vänster, tvärtom om du slår av rutan). Plan 2-trappan stiger åt väster, källartrappan går ned åt väster under den. Lila linjer = fasta punkter i planerna. Rödstreckad linje = fri höjd över nosningarna. Kontrollera krav (BBR 8:23) med KA.</p>
      {warn.map((w, i) => <p key={i} style={{ color: "#9a4a3a", fontSize: 13 }}>⚠ {w}</p>)}
      <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
        <button onClick={() => setZoom((z) => Math.max(1, z / 1.4))}>−</button>
        <button onClick={() => setZoom((z) => Math.min(6, z * 1.4))}>+</button>
        <button onClick={() => setZoom(1)}>Hela</button>
        <label style={{ fontSize: 13, alignSelf: "center", marginLeft: 8 }}><input type="checkbox" disabled={ro} checked={mirror} onChange={(e) => update({ mirror: e.target.checked })} /> Entrén till vänster (sedd från norr)</label>
        <span className="sub" style={{ margin: 0, alignSelf: "center" }}>Zoom {r(zoom * 100)} % – dra/rulla för att flytta</span>
      </div>
      <div style={{ overflow: "auto", WebkitOverflowScrolling: "touch", border: "1px solid #ddd" }}>
        <div style={{ width: zoom * 100 + "%", minWidth: zoom * 100 + "%" }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 12 }}>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 6px" }}>Fasta mått (plan-x, mm)</h3>
          <table style={{ fontSize: 13, fontFamily: "ui-monospace, monospace" }}>
            <tbody>
              {row("Trappa 2 – fot (öst)", X2)}
              {row("Trappa 2 – topp / avsats slut (väst)", geo.t2)}
              {row("Hål i plan 2-golvet", geo.h2A, "till " + r(geo.h2B))}
              {row("Källartrappa – topp (ingång)", x1, x1 === x1Auto ? "tidigast möjliga (auto)" : "tidigast " + r(x1Auto))}
              {row("Källartrappa – fot", geo.s1foot, r(X2 - geo.s1foot) + " mm väster om trappa 2:s fot")}
              {row("Hål i plan 1-golvet", geo.holeA, "till " + r(geo.holeB) + " (" + r(c1.holeLen) + " långt)")}
              {row("Fot i förhållande till gymmets östvägg", 6430 - geo.s1foot, "mm in i gymmet")}
            </tbody>
          </table>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 6px" }}>Lägen att styra</h3>
          <div style={{ display: "grid", gridTemplateColumns: "auto 90px", gap: 6, fontSize: 13, alignItems: "center" }}>
            <span>Trappa 2:s fot (plan-x)</span>
            <input disabled={ro} inputMode="decimal" value={space.x2 ?? X2} onChange={(e) => update({ x2: e.target.value })} style={{ width: 80 }} />
            <span>Källartrappans topp (plan-x, tomt = tidigast: {r(x1Auto)})</span>
            <input disabled={ro} inputMode="decimal" value={space.x1 ?? ""} onChange={(e) => update({ x1: e.target.value })} style={{ width: 80 }} />
            <span>Trappans undersida under nosningen (mm)</span>
            <input disabled={ro} inputMode="decimal" value={space.st ?? STAIR_DEFAULTS.st} onChange={(e) => update({ st: e.target.value })} style={{ width: 80 }} />
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
        {panel("s1", s1, c1)}
        {panel("s2", s2, c2)}
      </div>
      <h3 style={{ marginTop: 16 }}>Egna markeringar (entré, dörrar, källargolv …)</h3>
      <p className="sub">Mått i plan-x. Golv = färgat band på golvnivån, Dörr = öppning med höjd. Lämna "till" tomt = fortsätter.</p>
      {marks.map((m, i) => {
        const setM = (k, v) => update({ marks: marks.map((q, j) => (j === i ? { ...q, [k]: v } : q)) });
        const inp = (k, w) => <input disabled={ro} inputMode="decimal" value={m[k] ?? ""} onChange={(e) => setM(k, e.target.value)} style={{ width: w }} />;
        return (
          <div key={i} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 6, fontSize: 13 }}>
            <input disabled={ro} value={m.label ?? ""} onChange={(e) => setM("label", e.target.value)} style={{ width: 150 }} />
            <select disabled={ro} value={m.kind} onChange={(e) => setM("kind", e.target.value)}><option value="golv">Golv</option><option value="dorr">Dörr/hål</option></select>
            <select disabled={ro} value={m.level} onChange={(e) => setM("level", e.target.value)}><option value="0">Källare</option><option value="1">Plan 1</option><option value="2">Plan 2</option></select>
            från {inp("from", 70)} till {inp("to", 70)}
            {m.kind === "dorr" && <>höjd {inp("h", 60)}</>}
            {!ro && <button onClick={() => update({ marks: marks.filter((_, j) => j !== i) })}>Ta bort</button>}
          </div>
        );
      })}
      {!ro && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button onClick={() => update({ marks: [...marks, { label: "Entré", kind: "golv", level: "1", from: "", to: "" }] })}>+ Entré (plan 1)</button>
          <button onClick={() => update({ marks: [...marks, { label: "Dörr vardagsrum", kind: "dorr", level: "1", from: "", to: "", h: "2100" }] })}>+ Dörr/hål</button>
          <button onClick={() => update({ marks: [...marks, { label: "Källargolv", kind: "golv", level: "0", from: "", to: "" }] })}>+ Källargolv</button>
        </div>
      )}
      <p className="sub">Plan 2-trappans våningshöjd (3 195) är ungefärlig (K: fri höjd plan 1 2 897 + bjälklag 298; arkitektens 3D 2 800 fri → 3 098).</p>
    </div>
  );
}
