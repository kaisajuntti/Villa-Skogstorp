// Trappor – steg 1: bara blocken (Tillbyggnad | Trapphall | Entré) och våningarna (källare, plan 1, plan 2).
// Alla mått i planritningarnas x (mm). Record space:stairs.sec = { xW, xTB, xTE, xE, H1, H2, t, kt }.
import { useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { SECTION_DEFAULTS, normSection, sectionSvg, stair2Calc, stair1Calc, WINS_DEFAULT } from "../planner/stairSection.js";

const XF = [
  ["xE", "Entré – östra kant", "mm (plan-x)"],
  ["xTE", "Gräns trapphall | entré", "mm (plan-x)"],
  ["xTB", "Gräns tillbyggnad | trapphall", "mm (plan-x)"],
  ["xW", "Tillbyggnad – västra ytterkant", "mm (plan-x)"],
  ["wW", "Tillbyggnad – västvägg, tjocklek", "mm"],
  ["wTB", "Vägg mot trapphallen, tjocklek", "mm"],
];
const HOLE = [
  ["holeA", "Hål i plan 1-golvet – kant i trapphallen", "mm (x)"],
  ["holeB", "Hål i plan 1-golvet – kant i tillbyggnaden", "mm (x)"],
];
const ST1 = [
  ["n1", "Antal stigningar", "st"],
  ["w1", "Varav lutande steg (överst)", "st"],
  ["G1", "Stegdjup, raka steg", "mm"],
  ["sw1", "Trappbredd (även ingången vid svängen)", "mm"],
  ["wd1", "Utrymme per lutande steg i sektionen (tomt = trappbredd / antal)", "mm"],
  ["head", "Fri höjd under plan 2-trappans undersida (vid kanten)", "mm"],
  ["head1", "Fri höjd mot plan 1-golvet där källartrappan går ned", "mm"],
  ["st", "Plan 2-trappans undersida under nosningen", "mm"],
  ["top1", "Källartrappans topp (tomt = tidigast möjliga)", "mm (x)"],
  ["ow", "Öppning i väggen under plan 2-trappan: bredd", "mm"],
  ["oxe", "Öppningens östra kant (tomt = där källartrappan börjar)", "mm (x)"],
];
const ST2 = [
  ["n2", "Antal stigningar", "st"],
  ["sw2", "Trappbredd", "mm"],
  ["G2", "Stegdjup, raka steg", "mm"],
  ["land2", "Avsats överst (0 = ingen)", "mm"],
  ["top2", "Trappans topp (översta stigningen)", "mm (x)"],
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
  const c2 = stair2Calc(sec);
  const c1 = stair1Calc(sec);
  const hLo = Math.min(sec.holeA, sec.holeB), hHi = Math.max(sec.holeA, sec.holeB);
  const warn = [];
  if (c1.x1 > c1.xAuto + 1) warn.push(`Källartrappans topp (x ${Math.round(c1.x1)}) ligger ${Math.round(c1.x1 - c1.xAuto)} mm för långt åt öster: mindre än ${sec.head} mm fri höjd under plan 2-trappan. Högst x ${Math.round(c1.xAuto)}.`);
  if (hHi < c1.x1 - 1 || hLo > c1.holeLo + 1) warn.push(`Hålet i plan 1-golvet (x ${Math.round(hLo)}–${Math.round(hHi)}) räcker inte: källartrappan behöver x ${Math.round(c1.holeLo)}–${Math.round(c1.x1)} (${Math.round(c1.x1 - c1.holeLo)} långt).`);
  if (c1.foot < sec.xW + sec.wW) warn.push(`Källartrappans fot (x ${Math.round(c1.foot)}) ligger utanför tillbyggnadens insida (x ${Math.round(sec.xW + sec.wW)}).`);
  if (c2.top < sec.xTB - 1 && sec.t > c2.R) warn.push(`Plan 2-trappans topp (x ${Math.round(c2.top)}) ligger ${Math.round(sec.xTB - c2.top)} mm väster om väggens östra yta (x ${Math.round(sec.xTB)}): avsatsens överyta ligger ${Math.round(sec.t - c2.R)} mm in i plan 2-bjälklaget (${Math.round(sec.t)} tjockt) på den sträckan. Kräver att golvöppningen/bärlinjen vid väggen flyttas väster om trappans topp – konstruktörens fråga.`);
  const savePdf = async () => {
    const { newDoc, svgToJpeg } = await import("../planner/pdf.js");
    const svg = sectionSvg(sec, mirror, { date: new Date().toISOString().slice(0, 10) });
    const { dataUrl, ratio } = await svgToJpeg(svg, 5000);
    const doc = newDoc({ format: "a3", orientation: "landscape" });
    const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 8;
    let w = pw - 2 * m, h = w * ratio;
    if (h > ph - 2 * m) { h = ph - 2 * m; w = h / ratio; }
    doc.addImage(dataUrl, "JPEG", m, m, w, h);
    doc.save("Trappsektion_Villa_Skogstorp.pdf");
  };
  { const xe = Math.min(c2.foot, Number.isFinite(sec.oxe) ? sec.oxe : c1.x1);
    if (c1.x1 > xe + 1) warn.push(`Källartrappans topp (x ${Math.round(c1.x1)}) ligger ${Math.round(c1.x1 - xe)} mm öster om öppningens östra kant (x ${Math.round(xe)}): den delen av trappan hamnar bakom stängd vägg. Sätt fri höjd under plan 2-trappan till ${Math.round(sec.head1)} eller flytta öppningen.`); }
  const setSec = (k, v) => update({ sec: { ...raw, [k]: v } });
  const field = ([k, label, unit]) => (
    <label key={k} style={{ display: "contents" }}>
      <span style={{ fontSize: 13 }}>{label} ({unit})</span>
      <input disabled={ro} inputMode="decimal" value={raw[k] ?? (Number.isFinite(sec[k]) ? Math.round(sec[k]) : "")} onChange={(e) => setSec(k, e.target.value)} style={{ width: 90 }} />
    </label>
  );
  return (
    <div className="page wide">
      <h1>Trappor – sektion (steg 1: block och golv)</h1>
      <p className="sub">Bara strukturen: tre block i sidled (<b>Tillbyggnad · Trapphall · Entré</b>) och tre våningar. Plan 1 och källare har helt golv. Plan 2 har golv över tillbyggnaden och entrén men <b>inget golv över trapphallen</b>. Trappor läggs till när måtten sitter.</p>
      {warn.map((w, i) => <p key={i} style={{ color: "#9a4a3a", fontSize: 13, margin: "2px 0" }}>⚠ {w}</p>)}
      <div style={{ display: "flex", gap: 6, margin: "6px 0", alignItems: "center", flexWrap: "wrap" }}>
        <button onClick={() => setZoom((z) => Math.max(1, z / 1.4))}>−</button>
        <button onClick={() => setZoom((z) => Math.min(6, z * 1.4))}>+</button>
        <button onClick={() => setZoom(1)}>Hela</button>
        <button onClick={savePdf}>⬇ PDF (A3, för KA/byggare)</button>
        <label style={{ fontSize: 13, marginLeft: 8 }}><input type="checkbox" disabled={ro} checked={mirror} onChange={(e) => update({ mirror: e.target.checked })} /> Entrén till vänster (sedd från norr)</label>
      </div>
      <div style={{ overflow: "auto", WebkitOverflowScrolling: "touch", border: "1px solid #ddd" }}>
        <div style={{ width: zoom * 100 + "%", minWidth: zoom * 100 + "%" }} dangerouslySetInnerHTML={{ __html: sectionSvg(sec, mirror, { date: new Date().toISOString().slice(0, 10) }) }} />
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 12 }}>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Sidled (x, som i planritningarna)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{XF.map(field)}</div>
          <p className="sub" style={{ marginBottom: 0 }}>Från planritningen (plan 1): tillbyggnaden är väggarna a15n (mitt 2 566, 292 tjock) och a16 (mitt 6 455, 288 tjock) = 2 420–6 599 ute, 2 712–6 311 = 3 599 inne. Trapphallen 6 599–10 714 (4 115), entrén 10 714–13 355.</p>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Hål i plan 1-golvet (rött streck)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{HOLE.map(field)}</div>
          <p className="sub" style={{ marginBottom: 0 }}>Väggen mellan trapphall och tillbyggnad finns inte på plan 1 i sektionen.</p>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Fönster i trapphallen (bakväggen)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>
            {[["winSill", "Underkant över plan 1-golvet", "mm"], ["winH", "Fönsterhöjd", "mm"]].map((f) => field(f))}
          </div>
          <label style={{ display: "block", marginTop: 8, fontSize: 13 }}>Lägen (avstånd från trapphallens västra insida : bredd)
            <input disabled={ro} value={raw.wins ?? WINS_DEFAULT} onChange={(e) => setSec("wins", e.target.value)} style={{ width: "100%", marginTop: 4 }} />
          </label>
          <p className="sub" style={{ marginBottom: 0 }}>Södra väggen (a1) i plan 1 har två fönster: plan-x 7 380–8 530 (1 150) och 9 298–10 452 (1 154).</p>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Källartrappa</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{ST1.map((f) => field(f))}</div>
          <table style={{ marginTop: 8, fontSize: 13, fontFamily: "ui-monospace, monospace" }}>
            <tbody>
              <tr><td>Stigning</td><td>{(Math.round(c1.R * 10) / 10).toString().replace(".", ",")} mm</td><td>{c1.R <= 190 && c1.R >= 120 ? "✓" : "⚠ 120–190"}</td></tr>
              <tr><td>Raka steg</td><td>{c1.straight} × {Math.round(sec.G1)}</td><td>{sec.G1 >= 230 ? "✓" : "⚠ ≥ 230"}</td></tr>
              <tr><td>2·stigning + stegdjup</td><td>{Math.round(c1.twoRG)} mm</td><td>{c1.twoRG >= 570 && c1.twoRG <= 660 ? "✓ (570–660)" : "⚠"}</td></tr>
              <tr><td>Lutning (raka delen)</td><td>{(Math.round(c1.angle * 10) / 10).toString().replace(".", ",")}°</td><td>{c1.angle <= 38 ? "✓" : "⚠ brant"}</td></tr>
              <tr><td>Lutande steg, vinkel/steg</td><td>{c1.w} × {Math.round(c1.wAngDeg * 10) / 10}°</td><td></td></tr>
              <tr><td>Lutande steg i sektionen</td><td>{c1.w} × {Math.round(c1.wd)} mm</td><td>(= trappbredden)</td></tr>
              <tr><td>Stegdjup gånglinje (mitt)</td><td>{Math.round(c1.wdWalk)} mm</td><td>{c1.wdWalk >= 230 ? "✓" : "⚠ grunt (< 230)"}</td></tr>
              <tr><td>Stegdjup 150 från innerkant</td><td>{Math.round(c1.wdInner)} mm</td><td>{c1.wdInner >= 100 ? "✓" : "⚠ smalt"}</td></tr>
              <tr><td>Lopp</td><td>{Math.round(c1.L)} mm</td><td></td></tr>
              <tr><td>Topp / fot (x)</td><td>{Math.round(c1.x1)} / {Math.round(c1.foot)}</td><td></td></tr>
              <tr><td>Hål i plan 1-golv behövs</td><td>x {Math.round(c1.holeLo)}–{Math.round(c1.x1)}</td><td>{Math.round(c1.x1 - c1.holeLo)} långt</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Trappa plan 1 → plan 2</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{ST2.map(field)}</div>
          <table style={{ marginTop: 8, fontSize: 13, fontFamily: "ui-monospace, monospace" }}>
            <tbody>
              <tr><td>Stigning</td><td>{(Math.round(c2.R * 10) / 10).toString().replace(".", ",")} mm</td><td>{c2.R <= 190 && c2.R >= 120 ? "✓" : "⚠ 120–190"}</td></tr>
              <tr><td>Raka steg</td><td>{c2.straight} × {Math.round(sec.G2)}</td><td>{sec.G2 >= 230 ? "✓" : "⚠ ≥ 230"}</td></tr>
              <tr><td>2·stigning + stegdjup</td><td>{Math.round(c2.twoRG)} mm</td><td>{c2.twoRG >= 570 && c2.twoRG <= 660 ? "✓ (570–660)" : "⚠"}</td></tr>
              <tr><td>Lutning</td><td>{(Math.round(c2.angle * 10) / 10).toString().replace(".", ",")}°</td><td>{c2.angle <= 38 ? "✓" : "⚠ brant"}</td></tr>
              <tr><td>Lopp</td><td>{Math.round(c2.L)} mm</td><td></td></tr>
              <tr><td>Fot / topp (x)</td><td>{Math.round(c2.foot)} / {Math.round(c2.top)}</td><td>{c2.foot <= sec.xE ? "" : "⚠ fot bortom entréns kant"}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card" style={{ padding: 12 }}>
          <h3 style={{ margin: "0 0 8px" }}>Höjd</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 6, alignItems: "center" }}>{HF.map(field)}</div>
        </div>
      </div>
    </div>
  );
}
