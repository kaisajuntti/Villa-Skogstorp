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
  n2: 17,       // plan 2-trappan: antal stigningar (plan 1-golv → plan 2-golv)
  G2: 245,      // stegdjup, raka steg
  land2: 900,   // avsats överst (sista trampan, ett steg under plan 2-golvet)
  n1: 14,       // källartrappan: antal stigningar (källargolv → plan 1-golv)
  w1: 3,        // varav lutande steg överst
  G1: 250,      // stegdjup, raka steg
  wd1: 300,     // stegdjup, lutande steg (gånglinje)
  head: 2000,   // fri höjd under plan 2-trappans undersida (kan vara mindre vid kanten, ~1600)
  head1: 2000,  // fri höjd över källartrappan mot plan 1-golvets undersida (där man går ned: 2000)
  st: 200,      // plan 2-trappans undersida under nosningen
  winSill: 645, // fönster i trapphallens bakvägg: underkant över plan 1-golvet
  winH: 1800,   // fönsterhöjd
};
// Fönster i trapphallens bakvägg (södra väggen): 'avstånd från trapphallens västra insida : bredd', kommaseparerat (mm).
// Bakom trappan = trapphallens SÖDRA vägg (a1, y 7 402 i plan 1): två fönster, plan-x 7 380–8 530 och 9 298–10 452
// (trapphallens västra insida = plan-x 6 599).
export const WINS_DEFAULT = "781:1150, 2699:1154";
export function parseWins(str) {
  return String(str ?? "").split(",").map((p) => p.split(":").map((v) => parseFloat(v.replace(",", ".")))).filter((a) => a.length === 2 && a.every(Number.isFinite)).map(([off, w]) => ({ off, w }));
}
const n = (v, d) => { const x = parseFloat(String(v ?? "").replace(",", ".").replace(/\s/g, "")); return Number.isFinite(x) ? x : d; };
export function normSection(s = {}) {
  const o = {}; for (const k in SECTION_DEFAULTS) o[k] = n(s[k], SECTION_DEFAULTS[k]);
  // Hål i plan 1-golvet och öppning i väggen tillbyggnad | trapphall – standardvärden relativt gränsen xTB (ägarens utkast, ritat för hand)
  o.wLo = n(s.wLo, 0);                  // väggöppningens underkant (höjd över källargolv)
  o.wHi = n(s.wHi, o.H1 + 2100);
  o.wins = typeof s.wins === "string" ? s.wins : WINS_DEFAULT;
  o.top2 = n(s.top2, o.xTB);            // plan 2-trappans topp (översta stigningen), plan-x; standard = gränsen mot tillbyggnaden
  o.top1 = n(s.top1, NaN);              // källartrappans topp (ingång på plan 1); tomt = tidigast möjliga
  const c1 = stair1Calc(o);
  o.holeA = n(s.holeA, c1.x1);          // hål i plan 1-golvet: behövs från trappans topp …
  o.holeB = n(s.holeB, c1.holeLo);      // … till där fri höjd under golvet uppnås        // väggöppningens överkant (höjd över källargolv)
  return o;
}

// Källartrappan: går ned åt samma håll som plan 2-trappan stiger (mot tillbyggnaden), under den. Lutande steg överst.
// Toppen (x1) = tidigast där plan 2-trappans undersida (nosning − st) ligger ≥ head över plan 1-golvet.
export function stair1Calc(sec) {
  const c2 = stair2Calc(sec);
  const n1 = Math.max(2, Math.round(sec.n1)), R = sec.H1 / n1, w = Math.min(Math.max(0, Math.round(sec.w1)), n1 - 1);
  const depths = []; for (let k = 1; k <= n1 - 1; k++) depths.push(k > n1 - 1 - w ? sec.wd1 : sec.G1);
  const D = [0]; for (const d of depths) D.push(D[D.length - 1] + d);
  const L = D[n1 - 1];
  // tidigaste toppen under plan 2-trappan
  let xAuto = c2.top, prev = null;
  const pt = (k) => [c2.foot - c2.D[k - 1], k * c2.R - sec.st];
  let found = false; prev = pt(1);
  if (prev[1] >= sec.head) { xAuto = prev[0]; found = true; }
  for (let k = 2; k <= c2.n2 && !found; k++) { const q = pt(k); if (q[1] >= sec.head) { xAuto = prev[0] + (q[0] - prev[0]) * (sec.head - prev[1]) / (q[1] - prev[1]); found = true; } prev = q; }
  if (!found) xAuto = c2.top;
  const x1 = Number.isFinite(sec.top1) ? sec.top1 : xAuto, foot = x1 - L;
  let kFail = null; for (let k = 1; k <= n1; k++) if (k * R + sec.head1 > sec.H1 - sec.t) { kFail = k; break; }
  const holeLo = foot + (kFail ? D[kFail - 1] : L);
  // plan 1-trappans nosningshöjd vid x (över källargolv), för väggöppningen
  const nosingAt = (x) => { const t = x - foot; if (t <= 0) return 0; if (t >= L) return sec.H1; for (let k = 1; k < n1; k++) if (t < D[k]) return k * R; return sec.H1; };
  return { n1, w, R, depths, D, L, x1, xAuto, foot, holeLo, kFail, nosingAt, twoRG: 2 * R + sec.G1, angle: Math.atan2(R, sec.G1) * 180 / Math.PI, straight: n1 - 1 - w };
}

// Plan 2-trappan: foten i entrén, stiger mot tillbyggnaden, avsats överst ett steg under övre golvet.
export function stair2Calc(sec) {
  const n2 = Math.max(2, Math.round(sec.n2)), R = sec.H2 / n2, land = sec.land2 > 0 ? sec.land2 : 0;
  const depths = [];
  for (let k = 1; k <= n2 - 1; k++) depths.push(land && k === n2 - 1 ? land : sec.G2);
  const D = [0]; for (const d of depths) D.push(D[D.length - 1] + d);
  const L = D[n2 - 1], foot = sec.top2 + L;
  return { n2, R, depths, D, L, foot, top: sec.top2, twoRG: 2 * R + sec.G2, angle: Math.atan2(R, sec.G2) * 180 / Math.PI, straight: n2 - 1 - (land ? 1 : 0) };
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
  // fönster i trapphallens bakvägg = södra väggen (syns bakom trappan, sedd från norr)
  for (const w of parseWins(sec.wins)) {
    const xa = xTB + w.off, xb = xa + w.w;
    rect(xa, xb, P1 + sec.winSill, P1 + sec.winSill + sec.winH, `fill="#BFD9EA" fill-opacity="0.75" stroke="#3b6a8a" stroke-width="10"`);
    text((xa + xb) / 2, P1 + sec.winSill - 170, `${Math.round(xa)}–${Math.round(xb)}`, { s: 105, c: "#3b6a8a" });
  }
  {
    const ws = parseWins(sec.wins)[0];
    if (ws) {
      const xv = xTB + ws.off - 140, y1 = P1 + sec.winSill, y2 = y1 + sec.winH;
      line(xv, P1, xv, y2, `stroke="#3b6a8a" stroke-width="7"`); line(xv - 50, y1, xv + 50, y1, `stroke="#3b6a8a" stroke-width="7"`); line(xv - 50, y2, xv + 50, y2, `stroke="#3b6a8a" stroke-width="7"`);
      tx.push(`<text transform="translate(${X(xv) - 35},${Y((P1 + y1) / 2)}) rotate(-90)" text-anchor="middle" font-size="110" font-family="ui-monospace,monospace" fill="#3b6a8a">${Math.round(sec.winSill)}</text>`);
      tx.push(`<text transform="translate(${X(xv) - 35},${Y((y1 + y2) / 2)}) rotate(-90)" text-anchor="middle" font-size="110" font-family="ui-monospace,monospace" fill="#3b6a8a">${Math.round(sec.winH)}</text>`);
    }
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
  // plan 2-trappan
  {
    const c = stair2Calc(sec), xs = (k) => c.foot - c.D[k - 1]; // x för stigning k
    const pts = [[c.foot, P1]];
    for (let k = 1; k <= c.n2; k++) { pts.push([xs(k), P1 + k * c.R]); if (k < c.n2) pts.push([xs(k + 1), P1 + k * c.R]); }
    pts.push([xs(c.n2), P1]);
    g.push(`<polygon points="${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="#E4EAED" fill-opacity="0.55" stroke="#2f7d4f" stroke-width="14" stroke-linejoin="round"/>`);
    const dimH = (xa, xb, y, label, color = "#33312E") => {
      line(xa, y, xb, y, `stroke="${color}" stroke-width="8"`); line(xa, y - 50, xa, y + 50, `stroke="${color}" stroke-width="8"`); line(xb, y - 50, xb, y + 50, `stroke="${color}" stroke-width="8"`);
      text((xa + xb) / 2, y + 90, label, { s: 140, b: 1, c: color });
    };
    dimH(c.top, c.foot, P2 + 520, `plan 2-trappa: lopp ${Math.round(c.L)}`, "#2f7d4f");
    line(c.top, P2 + 520, c.top, P2, `stroke="#2f7d4f" stroke-width="5" stroke-dasharray="20 15"`); line(c.foot, P2 + 520, c.foot, P1 + c.R, `stroke="#2f7d4f" stroke-width="5" stroke-dasharray="20 15"`);
    text(c.foot, P2 + 880, `fot x ${Math.round(c.foot)}`, { b: 1, s: 150, c: "#2f7d4f" });
    text(c.top, P2 + 880, `topp x ${Math.round(c.top)}`, { b: 1, s: 150, c: "#2f7d4f" });
    // avsats
    if (sec.land2 > 0) dimH(c.top, c.top + sec.land2, P2 - 330, `avsats ${Math.round(sec.land2)}`, "#2f7d4f");
  }
  // källartrappan (går ned åt tillbyggnaden under plan 2-trappan)
  {
    const c = stair1Calc(sec), c2 = stair2Calc(sec);
    // plan 2-trappans undersida (fri höjd räknas härifrån)
    const up = []; for (let k = 1; k <= c2.n2; k++) up.push([c2.foot - c2.D[k - 1], P1 + k * c2.R - sec.st]);
    g.push(`<polyline points="${up.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="none" stroke="#7a2e8c" stroke-width="8" stroke-dasharray="30 24"/>`);
    const xs = (k) => c.foot + c.D[k - 1];
    const pts = [[c.foot, 0]];
    for (let k = 1; k <= c.n1; k++) { pts.push([xs(k), k * c.R]); if (k < c.n1) pts.push([xs(k + 1), k * c.R]); }
    pts.push([xs(c.n1), 0]);
    g.push(`<polygon points="${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="#E4EAED" stroke="#5A7A8C" stroke-width="14" stroke-linejoin="round"/>`);
    if (c.w > 0) { const i0 = c.n1 - c.w; rect(xs(i0), xs(c.n1), (c.n1 - c.w) * c.R - 25, (c.n1 - c.w) * c.R + 25, `fill="#9a4a3a" fill-opacity="0.7"`); text((xs(i0) + xs(c.n1)) / 2, (c.n1 - c.w) * c.R - 260, `${c.w} lutande steg`, { s: 120, c: "#9a4a3a" }); }
    // fri höjd vid toppen
    const hx = c.x1; line(hx, P1, hx, P1 + sec.head, `stroke="#7a2e8c" stroke-width="8"`);
    text(hx, P1 + sec.head + 110, `fri höjd under plan 2-trappa ${Math.round(sec.head)}`, { s: 120, c: "#7a2e8c" });
    const dimH = (xa, xb, y, label) => { line(xa, y, xb, y, `stroke="#5A7A8C" stroke-width="8"`); line(xa, y - 50, xa, y + 50, `stroke="#5A7A8C" stroke-width="8"`); line(xb, y - 50, xb, y + 50, `stroke="#5A7A8C" stroke-width="8"`); text((xa + xb) / 2, y - 190, label, { s: 140, b: 1, c: "#5A7A8C" }); };
    dimH(c.foot, c.x1, 330, `källartrappa: lopp ${Math.round(c.L)}`);
    line(c.foot, 330, c.foot, 0, `stroke="#5A7A8C" stroke-width="5" stroke-dasharray="20 15"`); line(c.x1, 330, c.x1, P1, `stroke="#5A7A8C" stroke-width="5" stroke-dasharray="20 15"`);
    text(c.foot, 330 + 130, `fot x ${Math.round(c.foot)}`, { b: 1, s: 150, c: "#5A7A8C" });
    text(c.x1, P1 - 330, `topp x ${Math.round(c.x1)}`, { b: 1, s: 150, c: "#5A7A8C" });
  }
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
