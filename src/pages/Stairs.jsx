// Trappor: 2D side section for the stairs (slopes, riser/tread, slab hole, headroom).
// Record space:stairs = { s1, s2, off2 } (see STAIR_DEFAULTS in planner/stairs.js).
import { useMemo } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { STAIR_DEFAULTS, stairCalc, stairSvg } from "../planner/stairs.js";

const FIELDS = [
  ["H", "Våningshöjd (golv–golv)", "mm"], ["n", "Antal stigningar", "st"], ["w", "Varav lutande steg (överst)", "st"],
  ["G", "Stegdjup, raka steg", "mm"], ["wd", "Stegdjup, lutande steg (gånglinje)", "mm"],
  ["t", "Bjälklagets tjocklek", "mm"], ["head", "Fri höjd över nosning", "mm"], ["width", "Trappbredd", "mm"],
];
const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");

export default function Stairs() {
  const ro = !canEdit();
  const [space, update] = useSpace("stairs");
  const s1 = { ...STAIR_DEFAULTS.s1, ...(space?.s1 || {}) };
  const s2 = { ...STAIR_DEFAULTS.s2, ...(space?.s2 || {}) };
  const off2 = space?.off2 ?? STAIR_DEFAULTS.off2;
  const c1 = useMemo(() => stairCalc(s1), [JSON.stringify(s1)]);
  const c2 = useMemo(() => stairCalc(s2), [JSON.stringify(s2)]);
  const svg = useMemo(() => stairSvg([
    { c: c1, base: 0, x0: 0, label: s1.name },
    { c: c2, base: c1.H, x0: Number(off2) || 0, label: s2.name },
  ]), [c1, c2, off2]);
  if (!space) return <div className="page"><p className="sub">Laddar …</p></div>;
  const set = (key, cur) => (k, v) => update({ [key]: { ...cur, [k]: v } });
  const warn = [];
  if ((Number(off2) || 0) < c1.L) warn.push(`Trappa 2 börjar (x ${Math.round(Number(off2) || 0)}) innan trappa 1 har nått plan 1 (x ${Math.round(c1.L)}): foten står över hålet i plan 1-bjälklaget. Öka förskjutningen till minst ${Math.round(c1.L)}.`);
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
      <p className="sub">Sidovy av trapporna: trappan stiger åt höger. Lutande steg (röd markering) ligger överst. Rödstreckad linje = fri höjd över nosningarna; hålet i bjälklaget börjar där den linjen når bjälklagets undersida. Kontrollera krav (BBR 8:23) med KA.</p>
      {warn.map((w, i) => <p key={i} style={{ color: "#9a4a3a", fontSize: 13 }}>⚠ {w}</p>)}
      <div dangerouslySetInnerHTML={{ __html: svg }} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
        {panel("s1", s1, c1)}
        {panel("s2", s2, c2)}
      </div>
      <label style={{ display: "block", marginTop: 10, fontSize: 13 }}>Trappa 2:s fot i sidled, från trappa 1:s fot (mm){" "}
        <input disabled={ro} inputMode="decimal" value={off2} onChange={(e) => update({ off2: e.target.value })} style={{ width: 90 }} />
      </label>
      <p className="sub">Plan 2-trappans våningshöjd är ett antagande (K: fri höjd plan 1 2 897 + bjälklag 298 = 3 195; arkitektens 3D visar 2 800 fri → 3 098). Bekräfta.</p>
    </div>
  );
}
