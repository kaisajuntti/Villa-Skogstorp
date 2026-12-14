// Trappor: 2D side section for the stairs (slopes, riser/tread, slab hole, headroom).
// Record space:stairs = { s1, s2, off2 } (see STAIR_DEFAULTS in planner/stairs.js).
import { useMemo, useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { STAIR_DEFAULTS, stairCalc, stairSvg, autoX1 } from "../planner/stairs.js";

const FIELDS = [
  ["H", "Våningshöjd (golv–golv)", "mm"], ["n", "Antal stigningar", "st"], ["w", "Varav lutande steg (överst)", "st"],
  ["G", "Stegdjup, raka steg", "mm"], ["wd", "Stegdjup, lutande steg (gånglinje)", "mm"],
  ["land", "Avsats överst (0 = ingen)", "mm"], ["t", "Bjälklagets tjocklek", "mm"], ["head", "Fri höjd över nosning", "mm"], ["width", "Trappbredd", "mm"],
];
const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");

export default function Stairs() {
  const ro = !canEdit();
  const [zoom, setZoom] = useState(1);
  const [space, update] = useSpace("stairs");
  const s1 = { ...STAIR_DEFAULTS.s1, ...(space?.s1 || {}) };
  const s2 = { ...STAIR_DEFAULTS.s2, ...(space?.s2 || {}) };
  const off2 = space?.off2 ?? STAIR_DEFAULTS.off2;
  const c1 = useMemo(() => stairCalc(s1), [JSON.stringify(s1)]);
  const c2 = useMemo(() => stairCalc(s2), [JSON.stringify(s2)]);
  const st = Number(space?.st ?? STAIR_DEFAULTS.st) || 0;
  const x2 = Number(off2) || 0;
  const xAuto = autoX1(c2, x2, st, c1.head);
  const x1 = String(space?.x1 ?? "").trim() !== "" ? Number(space.x1) : xAuto;
  const marks = space?.marks || [];
  const svg = useMemo(() => stairSvg([
    { c: c1, base: 0, x0: x1, dir: -1, label: "källare" },
    { c: c2, base: c1.H, x0: x2, dir: 1, label: "plan 2" },
  ], marks), [c1, c2, x1, x2, JSON.stringify(marks)]);
  if (!space) return <div className="page"><p className="sub">Laddar …</p></div>;
  const set = (key, cur) => (k, v) => update({ [key]: { ...cur, [k]: v } });
  const warn = [];
  if (x1 < xAuto - 1) warn.push(`Källartrappans topp (x ${Math.round(x1)}) ligger för långt åt vänster: under trappa 2 är det bara ${Math.round(Math.max(0, ...Array.from({ length: c2.n }, (_, i) => ((i + 1) * c2.R - st) * (c2.X[i] <= x1 - x2 ? 1 : 0))))} mm fritt. Tidigast x ${Math.round(xAuto)}.`);
  const panel = (key, cur, c) => (
    <div className="card" style={{ flex: "1 1 320px", padding: 12 }}>
      <h3 style={{ margin: "0 0 8px" }}>{cur.name}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 6, alignItems: "center" }}>
        {FIELDS.map(([k, label, unit]) => (
          <label key={k} style={{ display: "contents" }}>
            <span style={{ fontSize: 12.5 }}>{label} ({unit})</span>
            <input disabled={ro} inputMode="decimal" value={cur[k]} onChange={(e) => set(key, cur)(k, e.target.value)} style={{ width: 80 }} />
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
          <tr><td>Lopp (längd i plan)</td><td>{Math.round(c.L)} mm</td><td></td></tr>
          <tr><td>Hål i bjälklaget</td><td>{Math.round(c.holeLen)} mm</td><td>fri höjd {c.head}</td></tr>
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="page wide">
      <h1>Trappor – sektion</h1>
      <p className="sub">Sidovy av trapporna, båda går åt höger: plan 2-trappan stiger, källartrappan går ner under den så fort det är minst fri höjd under trappa 2:s undersida. Lutande steg (röd markering) ligger överst. Rödstreckad linje = fri höjd över nosningarna; hålet i bjälklaget börjar där den linjen når bjälklagets undersida. Kontrollera krav (BBR 8:23) med KA.</p>
      {warn.map((w, i) => <p key={i} style={{ color: "#9a4a3a", fontSize: 13 }}>⚠ {w}</p>)}
      <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
        <button onClick={() => setZoom((z) => Math.max(1, z / 1.4))}>−</button>
        <button onClick={() => setZoom((z) => Math.min(6, z * 1.4))}>+</button>
        <button onClick={() => setZoom(1)}>Hela</button>
        <span className="sub" style={{ margin: 0, alignSelf: "center" }}>Zoom {Math.round(zoom * 100)} % – dra/rulla för att flytta</span>
      </div>
      <div style={{ overflow: "auto", WebkitOverflowScrolling: "touch", maxHeight: "75vh", border: "1px solid #ddd" }}>
        <div style={{ width: zoom * 100 + "%", minWidth: zoom * 100 + "%" }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
        {panel("s1", s1, c1)}
        {panel("s2", s2, c2)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "auto 90px", gap: 6, marginTop: 10, fontSize: 13, alignItems: "center", maxWidth: 520 }}>
        <span>Trappa 2:s fot i sidled (mm)</span>
        <input disabled={ro} inputMode="decimal" value={off2} onChange={(e) => update({ off2: e.target.value })} style={{ width: 80 }} />
        <span>Källartrappans topp i sidled (mm, tomt = så tidigt det går: {Math.round(xAuto)})</span>
        <input disabled={ro} inputMode="decimal" value={space.x1 ?? ""} onChange={(e) => update({ x1: e.target.value })} style={{ width: 80 }} />
        <span>Trappans undersida under nosningen (mm)</span>
        <input disabled={ro} inputMode="decimal" value={space.st ?? STAIR_DEFAULTS.st} onChange={(e) => update({ st: e.target.value })} style={{ width: 80 }} />
      </div>
      <h3 style={{ marginTop: 16 }}>Markeringar (entré, dörrar, källargolv …)</h3>
      <p className="sub">Läge i sidled i samma mått som ovan (0 = plan 2-trappans fot, höger = positivt). Golv = färgat band på golvnivån, Dörr = öppning med höjd. Lämna "till" tomt = fortsätter.</p>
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
      <p className="sub">Plan 2-trappans våningshöjd är ett antagande (K: fri höjd plan 1 2 897 + bjälklag 298 = 3 195; arkitektens 3D visar 2 800 fri → 3 098). Bekräfta.</p>
    </div>
  );
}
