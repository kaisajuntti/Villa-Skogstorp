// Trappsektion, steg 1: bara blocken och våningarna (inga trappor). Alla mått i planritningarnas x (mm, väst = lägre x) och höjd (mm).
// Block i x: Tillbyggnad | Trapphall | Entré. Golv: källare (helt), plan 1 (helt), plan 2 (golv över tillbyggnad och entré – INTE över trapphallen).
export const SECTION_DEFAULTS = {
  xW: 2420,     // tillbyggnadens västra ytterkant (väggen a15n, mitt 2566, 292 tjock)
  xTB: 6599,    // gräns tillbyggnad | trapphall = östra ytan på väggen a16 (mitt 6455, 288 tjock)
  wW: 292,      // västvägg, tjocklek
  wTB: 288,     // vägg mot trapphallen, tjocklek
  xTE: 10714,   // gräns trapphall | entré (rumsgräns s1 i plan 1)
  xE: 13355,    // entréns östra kant (gräns mot hall)
  H1: 2515,     // källargolv → plan 1-golv
  H2: 3198,     // plan 1-golv → plan 2-golv
  t: 298,       // bjälklagets tjocklek
  kt: 150,      // källarplattans tjocklek
};
const n = (v, d) => { const x = parseFloat(String(v ?? "").replace(",", ".").replace(/\s/g, "")); return Number.isFinite(x) ? x : d; };
export function normSection(s = {}) {
  const o = {}; for (const k in SECTION_DEFAULTS) o[k] = n(s[k], SECTION_DEFAULTS[k]);
  // Hål i plan 1-golvet och öppning i väggen tillbyggnad | trapphall – standardvärden relativt gränsen xTB (ägarens utkast, ritat för hand)
  o.holeA = n(s.holeA, o.xTB + 3000);   // hålets kant inne i trapphallen
  o.holeB = n(s.holeB, o.xTB - 1800);   // hålets kant inne i tillbyggnaden
  o.wLo = n(s.wLo, 0);                  // väggöppningens underkant (höjd över källargolv)
  o.wHi = n(s.wHi, o.H1 + 2100);        // väggöppningens överkant (höjd över källargolv)
  return o;
}

export function sectionSvg(sec, mirror = true) {
  const { xW, xTB, xTE, xE, H1, H2, t, kt, wW, wTB, holeA, holeB, wLo, wHi } = sec;
  const hLo = Math.min(holeA, holeB), hHi = Math.max(holeA, holeB);
  const left = xW - 900, right = xE + 2500;
  const P1 = H1, P2 = H1 + H2;
  const top = P2 + 1700, bot = -kt - 1000;
  const W = right - left;
  const X = (x) => (mirror ? left + right - x : x); // mirrored x for geometry
  const Y = (y) => top - y;
  const g = [], tx = [];
  const line = (x1, y1, x2, y2, st) => g.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" ${st}/>`);
  const rect = (xa, xb, ya, yb, st) => g.push(`<rect x="${Math.min(X(xa), X(xb))}" y="${Y(Math.max(ya, yb))}" width="${Math.abs(xb - xa)}" height="${Math.abs(yb - ya)}" ${st}/>`);
  const text = (x, y, s, o = {}) => tx.push(`<text x="${X(x)}" y="${Y(y)}" text-anchor="${o.a || "middle"}" font-size="${o.s || 150}" font-weight="${o.b ? 700 : 400}" font-family="ui-monospace,monospace" fill="${o.c || "#33312E"}">${s}</text>`);
  const slab = `fill="#C9C4BA" stroke="#33312E" stroke-width="12"`;
  const blocks = [
    { name: "TILLBYGGNAD", a: xW, b: xTB, c: "#5A7A8C" },
    { name: "TRAPPHALL", a: xTB, b: xTE, c: "#9a4a3a" },
    { name: "ENTRÉ", a: xTE, b: xE, c: "#2f7d4f" },
  ];
  // block bands (background) + names
  for (const bl of blocks) {
    rect(bl.a, bl.b, bot + 300, top - 800, `fill="${bl.c}" fill-opacity="0.08"`);
    text((bl.a + bl.b) / 2, top - 330, bl.name, { b: 1, s: 210, c: bl.c });
    text((bl.a + bl.b) / 2, top - 600, bl.name === "TILLBYGGNAD" ? `${Math.round(bl.b - bl.a)} ute · ${Math.round(xTB - wTB - xW - wW)} inne` : `${Math.round(bl.b - bl.a)} mm bred`, { s: 140, c: bl.c });
  }
  // tillbyggnadens väggar (väst + mot trapphallen) som band, med invändigt mått
  const wallBand = `fill="#8c887f" fill-opacity="0.55" stroke="#33312E" stroke-width="6"`;
  rect(xW, xW + wW, bot + 300, top - 800, wallBand);
  // väggen mot trapphallen, med öppning wLo–wHi (borttagen vägg)
  if (wLo > bot + 300) rect(xTB - wTB, xTB, bot + 300, wLo, wallBand);
  rect(xTB - wTB, xTB, wHi, top - 800, wallBand);
  rect(xTB - wTB, xTB, wLo, wHi, `fill="none" stroke="#c0392b" stroke-width="12" stroke-dasharray="40 25"`);
  text(xTB - wTB / 2, wHi + 110, `vägg bort ${Math.round(wLo)}–${Math.round(wHi)}`, { s: 120, c: "#c0392b" });
  {
    const a = xW + wW, b = xTB - wTB, y = bot + 640;
    line(a, y, b, y, `stroke="#33312E" stroke-width="8"`); line(a, y - 60, a, y + 60, `stroke="#33312E" stroke-width="8"`); line(b, y - 60, b, y + 60, `stroke="#33312E" stroke-width="8"`);
    text((a + b) / 2, y + 90, `invändigt ${Math.round(b - a)}`, { b: 1, s: 170 });
  }
  // floors
  const floor = (lv, a, b, thick) => rect(a, b, lv - thick, lv, slab);
  floor(0, xW, xE, kt);                       // källarplatta: helt
  floor(P1, xW, hLo, t);                      // plan 1: golv, utom hålet
  floor(P1, hHi, xE, t);
  rect(hLo, hHi, P1 - t, P1, `fill="none" stroke="#c0392b" stroke-width="12" stroke-dasharray="40 25"`);
  text((hLo + hHi) / 2, P1 + 110, `hål i plan 1-golv x ${Math.round(hLo)}–${Math.round(hHi)} (${Math.round(hHi - hLo)} långt)`, { s: 140, b: 1, c: "#c0392b" });
  floor(P2, xW, xTB, t);                      // plan 2: över tillbyggnaden
  floor(P2, xTE, xE, t);                      // plan 2: över entrén
  // (inget golv plan 2 över trapphallen: öppet upp mot taket)
  tx.push(`<text x="${X((xTB + xTE) / 2)}" y="${Y(P2 + t / 2 + 90)}" text-anchor="middle" font-size="150" fill="#9a4a3a" font-family="ui-monospace,monospace">ingen bjälklag – öppet</text>`);
  // level lines + labels (left margin = west side; labels on the outer edge)
  for (const [lv, label] of [[0, "KÄLLARE golv"], [P1, "PLAN 1 golv"], [P2, "PLAN 2 golv"]]) {
    line(xW - 400, lv, xE + 400, lv, `stroke="#33312E" stroke-width="6" stroke-dasharray="40 30"`);
    text(xE + 420, lv + 60, `${label} +${lv}`, { a: mirror ? "end" : "start", s: 140 });
  }
  // height dims
  const dimV = (x, y1, y2, label) => {
    line(x, y1, x, y2, `stroke="#33312E" stroke-width="8"`);
    line(x - 60, y1, x + 60, y1, `stroke="#33312E" stroke-width="8"`);
    line(x - 60, y2, x + 60, y2, `stroke="#33312E" stroke-width="8"`);
    tx.push(`<text transform="translate(${X(x) - 40},${Y((y1 + y2) / 2)}) rotate(-90)" text-anchor="middle" font-size="170" font-weight="700" font-family="ui-monospace,monospace" fill="#33312E">${label}</text>`);
  };
  dimV(xW - 250, 0, P1, H1);
  dimV(xW - 250, P1, P2, H2);
  // boundaries: big vertical lines + big x labels at bottom
  const bnd = [[xW, "tillbyggnad väst"], [xTB, "tillbyggnad | trapphall"], [xTE, "trapphall | entré"], [xE, "entré öst"]];
  bnd.forEach(([x, label], i) => {
    line(x, bot + 300, x, top - 800, `stroke="#33312E" stroke-width="14"`);
    text(x, bot + 120 - (i % 2) * 260, `x ${Math.round(x)}`, { b: 1, s: 190 });
  });
  const vb = `${left} 0 ${W} ${top - bot + 400}`;
  const grp = mirror ? g.join("") : g.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" style="width:100%;height:auto;background:#FAF8F3;border:1px solid #ddd">${grp}${tx.join("")}</svg>`;
}
