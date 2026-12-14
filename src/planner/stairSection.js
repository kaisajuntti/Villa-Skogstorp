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
  sw1: 900,     // källartrappans bredd (även ingången vid svängen)
  sw2: 900,     // plan 2-trappans bredd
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
  o.wd1 = n(s.wd1, NaN);                // stegdjup lutande steg på gånglinjen; tomt = beräknas från trappbredden (90° delat på antalet kilsteg, gånglinje på mitten)
  o.ow = n(s.ow, o.sw1);                // öppning i väggen under plan 2-trappan: bredd (x-led); standard = trappbredden (= svängens utbredning)
  o.oxe = n(s.oxe, NaN);                // öppningens östra kant (x); tomt = där källartrappan börjar (topp x1)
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
  // lutande steg: svängen (90°) fyller en kvadrat lika bred som trappan, så de w kilstegen tar tillsammans trappbredden i sektionen (wd = bredd / w); stegdjup på gånglinjen (mitt) = (bredd/2) · vinkel, bara som komfortmått
  const wAng = w > 0 ? (Math.PI / 2) / w : 0, wdAuto = w > 0 ? sec.sw1 / w : 0, wdWalk = (sec.sw1 / 2) * wAng, wd = Number.isFinite(sec.wd1) ? sec.wd1 : wdAuto;
  const wdInner = 150 * wAng; // stegdjup 150 mm från innerkanten
  const depths = []; for (let k = 1; k <= n1 - 1; k++) depths.push(k > n1 - 1 - w ? wd : sec.G1);
  const D = [0]; for (const d of depths) D.push(D[D.length - 1] + d);
  const L = D[n1 - 1];
  // x där plan 2-trappans undersida (nosning − st) ligger h över plan 1-golvet (tidigast, räknat från foten västerut)
  const findX = (h) => {
    const pt = (k) => [c2.foot - c2.D[k - 1], k * c2.R - sec.st];
    let prev = pt(1);
    if (prev[1] >= h) return prev[0];
    for (let k = 2; k <= c2.n2; k++) { const q = pt(k); if (q[1] >= h) return prev[0] + (q[0] - prev[0]) * (h - prev[1]) / (q[1] - prev[1]); prev = q; }
    return c2.top;
  };
  const xAuto = findX(sec.head), xHead1 = findX(sec.head1);
  const x1 = Number.isFinite(sec.top1) ? sec.top1 : xAuto, foot = x1 - L;
  let kFail = null; for (let k = 1; k <= n1; k++) if (k * R + sec.head1 > sec.H1 - sec.t) { kFail = k; break; }
  // nosningslinjens höjd över källargolvet vid x (rät linje mellan nosningarna)
  const lineAt = (x) => { const t = x - foot; if (t <= 0) return 0; if (t >= L) return sec.H1; for (let k = 1; k < n1; k++) if (t < D[k]) return k * R + R * (t - D[k - 1]) / (D[k] - D[k - 1]); return sec.H1; };
  // hålet i plan 1-golvet börjar där fri höjd mot golvets undersida precis är head1
  const lim = sec.H1 - sec.t - sec.head1;
  let holeLo = x1;
  if (lineAt(foot) > lim) holeLo = foot;
  else for (let k = 1; k < n1; k++) { const a = k * R, b = (k + 1) * R; if (b > lim) { holeLo = foot + D[k - 1] + (D[k] - D[k - 1]) * (lim - a) / (b - a); break; } }
  // plan 2-trappans undersida (höjd över källargolvet) vid x
  const c2u = stair2Calc(sec);
  const under2At = (x) => { const pts = []; for (let k = 1; k <= c2u.n2; k++) pts.push([c2u.foot - c2u.D[k - 1], sec.H1 + k * c2u.R - sec.st]); for (let i = 0; i < pts.length - 1; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[i + 1]; if (x <= xa && x >= xb) return ya + (yb - ya) * (xa - x) / (xa - xb); } return NaN; };
  // plan 1-trappans nosningshöjd vid x (över källargolv), för väggöppningen
  const nosingAt = (x) => { const t = x - foot; if (t <= 0) return 0; if (t >= L) return sec.H1; for (let k = 1; k < n1; k++) if (t < D[k]) return k * R; return sec.H1; };
  return { n1, w, wd, wdAuto, wdWalk, wdInner, wAngDeg: wAng * 180 / Math.PI, R, depths, D, L, x1, xAuto, xHead1, foot, holeLo, kFail, nosingAt, lineAt, under2At, twoRG: 2 * R + sec.G1, angle: Math.atan2(R, sec.G1) * 180 / Math.PI, straight: n1 - 1 - w };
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

const nf = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const df = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");

// meta = { title, date } – skrivs i marginalen. Ritningen = sektion sedd från norr; marginalen till höger = sammanfattning.
export function sectionSvg(sec, mirror = true, meta = {}) {
  const { xW, xTB, xTE, xE, H1, H2, t, kt, wW, wTB, holeA, holeB, wLo, wHi } = sec;
  const hLo = Math.min(holeA, holeB), hHi = Math.max(holeA, holeB);
  const left = xW - 900, right = xE + 2500;
  const P1 = H1, P2 = H1 + H2;
  const top = P2 + 2300, bot = -kt - 2950;
  const W = right - left, PW = 6200, px0 = right + 400;
  const X = (x) => (mirror ? left + right - x : x); // mirrored x for geometry
  const Y = (y) => top - y;
  const g = [], tx = [];
  const INK = "#33312E";
  const line = (x1, y1, x2, y2, st) => g.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" ${st}/>`);
  const rect = (xa, xb, ya, yb, st) => g.push(`<rect x="${Math.min(X(xa), X(xb))}" y="${Y(Math.max(ya, yb))}" width="${Math.abs(xb - xa)}" height="${Math.abs(yb - ya)}" ${st}/>`);
  const text = (x, y, s, o = {}) => tx.push(`<text x="${X(x)}" y="${Y(y)}" text-anchor="${o.a || "middle"}" font-size="${o.s || 150}" font-weight="${o.b ? 700 : 400}" font-family="ui-monospace,monospace" fill="${o.c || INK}" paint-order="stroke" stroke="#FAF8F3" stroke-width="45" stroke-linejoin="round">${s}</text>`);
  const vtext = (x, ymid, s, o = {}) => tx.push(`<text transform="translate(${X(x)},${Y(ymid)}) rotate(-90)" text-anchor="middle" font-size="${o.s || 150}" font-weight="${o.b ? 700 : 400}" font-family="ui-monospace,monospace" fill="${o.c || INK}" paint-order="stroke" stroke="#FAF8F3" stroke-width="45" stroke-linejoin="round">${s}</text>`);
  const badge = (x, y, n, c = "#c0392b") => { g.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="125" fill="#fff" stroke="${c}" stroke-width="12"/>`); tx.push(`<text x="${X(x)}" y="${Y(y) + 52}" text-anchor="middle" font-size="150" font-weight="700" font-family="ui-monospace,monospace" fill="${c}">${n}</text>`); };
  const dimH = (xa, xb, y, label, color = INK, o = {}) => {
    line(xa, y, xb, y, `stroke="${color}" stroke-width="8"`); line(xa, y - 55, xa, y + 55, `stroke="${color}" stroke-width="8"`); line(xb, y - 55, xb, y + 55, `stroke="${color}" stroke-width="8"`);
    text((xa + xb) / 2, y + (o.below ? -190 : 90), label, { s: o.s || 140, b: 1, c: color });
  };
  const dimV = (x, y1, y2, label, color = INK, o = {}) => {
    line(x, y1, x, y2, `stroke="${color}" stroke-width="8"`); line(x - 55, y1, x + 55, y1, `stroke="${color}" stroke-width="8"`); line(x - 55, y2, x + 55, y2, `stroke="${color}" stroke-width="8"`);
    vtext(x + (o.dx ?? -150), (y1 + y2) / 2, label, { s: o.s || 160, b: 1, c: color });
  };
  const ext = (x, y1, y2, color) => line(x, y1, x, y2, `stroke="${color}" stroke-width="5" stroke-dasharray="20 15"`);
  const slab = `fill="#C9C4BA" stroke="${INK}" stroke-width="12"`;
  const red = `fill="none" stroke="#c0392b" stroke-width="12" stroke-dasharray="40 25"`;
  const c2 = stair2Calc(sec), c1 = stair1Calc(sec);
  const wins = parseWins(sec.wins);
  let open2 = null;

  // ---- block bands + names ----
  const blocks = [
    { name: "TILLBYGGNAD", a: xW, b: xTB, c: "#5A7A8C" },
    { name: "TRAPPHALL", a: xTB, b: xTE, c: "#9a4a3a" },
    { name: "ENTRÉ", a: xTE, b: xE, c: "#2f7d4f" },
  ];
  for (const bl of blocks) {
    rect(bl.a, bl.b, bot + 300, P2 + 1100, `fill="${bl.c}" fill-opacity="0.08"`);
    text((bl.a + bl.b) / 2, top - 330, bl.name, { b: 1, s: 210, c: bl.c });
    text((bl.a + bl.b) / 2, top - 600, bl.name === "TILLBYGGNAD" ? `${nf(bl.b - bl.a)} ute · ${nf(xTB - wTB - xW - wW)} inne` : `${nf(bl.b - bl.a)} mm bred`, { s: 140, c: bl.c });
  }
  // ---- väggar (band) ----
  const wallBand = `fill="#8c887f" fill-opacity="0.55" stroke="${INK}" stroke-width="6"`;
  rect(xW, xW + wW, bot + 300, P2 + 1100, wallBand);
  // väggen mot trapphallen finns inte på plan 1 i den här sektionen: bara källarvägg under och vägg över plan 2-golvet
  rect(xTB - wTB, xTB, bot + 300, wLo, wallBand);
  rect(xTB - wTB, xTB, P2, P2 + 1100, wallBand);
  // ---- fönster i södra väggen (bakom trappan): fyllning här, streckad markering ritas efter väggen under trappan ----
  for (const w of wins) {
    const xa = xTB + w.off, xb = xa + w.w;
    rect(xa, xb, P1 + sec.winSill, P1 + sec.winSill + sec.winH, `fill="#BFD9EA" fill-opacity="0.6"`);
  }
  // ---- golv ----
  const floor = (lv, a, b, th) => rect(a, b, lv - th, lv, slab);
  floor(0, xW, xE, kt);
  floor(P1, xW, hLo, t);
  floor(P1, hHi, xE, t);
  rect(hLo, hHi, P1 - t, P1, red);
  badge((hLo + hHi) / 2, P1 - t / 2, "①");
  floor(P2, xW, xTB, t);
  floor(P2, xTE, xE, t);
  text((xTB + xTE) / 2, P2 + 230, "inget golv plan 2 – öppet över trapphallen", { s: 130, c: "#9a4a3a" });
  // ---- nivålinjer ----
  for (const [lv, label] of [[0, "KÄLLARE golv"], [P1, "PLAN 1 golv"], [P2, "PLAN 2 golv"]]) {
    line(xW - 400, lv, xE + 400, lv, `stroke="${INK}" stroke-width="6" stroke-dasharray="40 30"`);
    text(xE + 420, lv + 60, `${label} +${nf(lv)}`, { a: mirror ? "end" : "start", s: 140 });
  }
  dimV(xW - 250, 0, P1, nf(H1), INK, { s: 170 });
  dimV(xW - 250, P1, P2, nf(H2), INK, { s: 170 });
  // ---- plan 2-trappan ----
  {
    const xs = (k) => c2.foot - c2.D[k - 1];
    const under = (x) => Math.max(P1, c1.under2At(x));
    const underPts = (xA, xB) => { const r = [[xA, under(xA)]]; for (let k = 1; k <= c2.n2; k++) { const x = xs(k); if (x < xA - 0.5 && x > xB + 0.5) r.push([x, under(x)]); } r.push([xB, under(xB)]); return r; };
    const poly = (pts, st) => g.push(`<polygon points="${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" ${st}/>`);
    // vägg under trappan (från plan 1-golvet upp till trappans undersida) med en vanlig öppning
    const xe = Math.min(c2.foot, Number.isFinite(sec.oxe) ? sec.oxe : c1.x1), xw = Math.max(c2.top, xe - sec.ow);
    const wallSt = `fill="#E6E1D7" stroke="${INK}" stroke-width="12" stroke-linejoin="round"`;
    for (const [xa, xb] of [[c2.foot, xe], [xw, c2.top]]) if (xa - xb > 1) poly([[xa, P1], ...underPts(xa, xb), [xb, P1]], wallSt);
    // trappkroppen: mellan trampornas nosningslinje och undersidan
    const treads = [[c2.foot, P1]];
    for (let k = 1; k <= c2.n2; k++) { treads.push([xs(k), P1 + k * c2.R]); if (k < c2.n2) treads.push([xs(k + 1), P1 + k * c2.R]); }
    const body = [...treads, ...underPts(c2.foot, c2.top).reverse().filter((q) => q[0] <= c2.foot)];
    poly(body, `fill="#ECE8DE" stroke="#2f7d4f" stroke-width="14" stroke-linejoin="round"`);
    // vange (bärande sidoplank): remsa mellan nosningslinjen och undersidan
    const nos = []; for (let k = 1; k <= c2.n2; k++) nos.push([xs(k), P1 + k * c2.R]);
    poly([...nos, ...underPts(c2.foot, c2.top).reverse().filter((q) => q[0] <= c2.foot)], `fill="#C9AE84" fill-opacity="0.85" stroke="#6b5430" stroke-width="10" stroke-linejoin="round"`);
    { const km = Math.max(1, Math.floor(c2.n2 / 2)), [xm, ym] = nos[km - 1]; text(xm - 80, ym - sec.st - 330, "vange", { s: 120, c: "#6b5430", a: "end" }); }
    open2 = { xe, xw, ue: under(xe), uw: under(xw) };
    const yC = P2 + 450, yT = P2 + 880;
    const land = sec.land2 > 0 ? sec.land2 : 0;
    if (land) dimH(c2.top, c2.top + land, yC, `avsats ${nf(land)}`, "#2f7d4f", { s: 125 });
    dimH(c2.top + land, c2.foot, yC, `${c2.straight} raka steg × ${nf(sec.G2)}`, "#2f7d4f", { s: 125 });
    dimH(c2.top, c2.foot, yT, `PLAN 2-TRAPPA: lopp ${nf(c2.L)} · ${c2.n2} × ${df(c2.R)}`, "#2f7d4f");
    ext(c2.top, yT, P2, "#2f7d4f"); ext(c2.foot, yT, P1 + c2.R, "#2f7d4f");
    text(c2.foot, P2 + 1250, `fot x ${nf(c2.foot)}`, { b: 1, s: 150, c: "#2f7d4f" });
    text(c2.top, P2 + 1250, `topp x ${nf(c2.top)}`, { b: 1, s: 150, c: "#2f7d4f" });
  }
  // ---- öppning i väggen under trappan: mått ----
  if (open2) {
    const { xe, xw, ue, uw } = open2;
    badge((xe + xw) / 2, P1 + 1150, "③", "#1f7a3a");
    dimH(xw, xe, P1 + 420, `öppning ${nf(xe - xw)}`, "#1f7a3a", { s: 135 });
    dimV(xe, P1, ue, `${nf(ue - P1)}`, "#1f7a3a", { dx: 150, s: 135 });
    dimV(xw, P1, uw, `${nf(uw - P1)}`, "#1f7a3a", { dx: -150, s: 135 });
  }
  // ---- fönster bakom väggen: streckad markering ----
  for (const w of wins) {
    const xa = xTB + w.off, xb = xa + w.w;
    rect(xa, xb, P1 + sec.winSill, P1 + sec.winSill + sec.winH, `fill="none" stroke="#3b6a8a" stroke-width="10" stroke-dasharray="45 30"`);
    if (w === wins[0]) badge((xa + xb) / 2, P1 + sec.winSill + sec.winH + 260, "②", "#3b6a8a");
  }
  if (wins[0]) {
    const xv = xTB + wins[0].off - 150, y1 = P1 + sec.winSill, y2 = y1 + sec.winH;
    dimV(xv, y1, y2, `${nf(sec.winH)}`, "#3b6a8a", { s: 115 });
  }
  // ---- källartrappan ----
  {
    const xs = (k) => c1.foot + c1.D[k - 1];
    const pts = [[c1.foot, 0]];
    for (let k = 1; k <= c1.n1; k++) { pts.push([xs(k), k * c1.R]); if (k < c1.n1) pts.push([xs(k + 1), k * c1.R]); }
    pts.push([xs(c1.n1), 0]);
    g.push(`<polygon points="${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="#E4EAED" stroke="#5A7A8C" stroke-width="14" stroke-linejoin="round"/>`);
    if (c1.w > 0) { const i0 = c1.n1 - c1.w; rect(xs(i0), xs(c1.n1), i0 * c1.R - 25, i0 * c1.R + 25, `fill="#9a4a3a" fill-opacity="0.7"`); }
    // fri höjd 1: mot plan 1-golvets undersida, vid hålets västra kant
    {
      const yb = c1.lineAt(hLo), yt = P1 - t, free = yt - yb, ok = free >= sec.head1 - 1, col = ok ? "#1f7a3a" : "#c0392b";
      dimV(hLo + 120, yb, yt, `fri höjd ${nf(free)}`, col, { dx: 55, s: 150 });
      ext(hLo, yb, yt, col);
    }
    // x-kedjor under ritningen
    const r1 = -kt - 520, r2 = -kt - 960, r3 = -kt - 1400;
    dimH(c1.foot, c1.x1, r1, `KÄLLARTRAPPA: lopp ${nf(c1.L)} · ${c1.n1} × ${df(c1.R)} · fot x ${nf(c1.foot)} · topp x ${nf(c1.x1)}`, "#5A7A8C", { below: true });
    ext(c1.foot, r1, 0, "#5A7A8C"); ext(c1.x1, r1, P1, "#5A7A8C");
    dimH(hLo, hHi, r2, `① HÅL I PLAN 1-GOLV: ${nf(hHi - hLo)} (x ${nf(hLo)}–${nf(hHi)})`, "#c0392b", { below: true });
    ext(hLo, r2, P1 - t, "#c0392b"); ext(hHi, r2, P1 - t, "#c0392b");
    // källartrappans fot mot källarens golvyta (tillbyggnadens insida)
    {
      const face = xTB - wTB, d = face - c1.foot, r4 = -kt - 1840, col = d >= 0 ? "#5A7A8C" : "#c0392b";
      if (d >= 0) dimH(c1.foot, face, r4, `KÄLLARTRAPPA IN I KÄLLARENS GOLVYTA: ${nf(d)} (från väggytan x ${nf(face)} till foten x ${nf(c1.foot)})`, col, { below: true });
      else dimH(face, c1.foot, r4, `KÄLLARTRAPPANS FOT: ${nf(-d)} innanför väggytan x ${nf(face)} (ingen golvyta i källarrummet)`, col, { below: true });
      ext(c1.foot, r4, 0, col); ext(face, r4, 0, col);
    }
    // plan 2-trappans fot in i entréhallen (från gränsen trapphall | entré)
    {
      const d = c2.foot - xTE, yy = P1 - t - 420;
      dimH(xTE, c2.foot, yy, `PLAN 2-TRAPPA IN I ENTRÉN: ${nf(d)}`, "#2f7d4f", { below: true });
      ext(xTE, yy, P1 - t, "#2f7d4f"); ext(c2.foot, yy, P1, "#2f7d4f");
    }
    const a = xW + wW, b = xTB - wTB;
    dimH(a, b, r3, `invändigt ${nf(b - a)}`, INK, { below: true });
    ext(a, r3, 0, "#999"); ext(b, r3, 0, "#999");
  }
  // ---- gränser + x-etiketter ----
  [[xW, 0], [xTB, 1], [xTE, 0], [xE, 1]].forEach(([x, k]) => {
    line(x, bot + 300, x, P2 + 1100, `stroke="${INK}" stroke-width="14"`);
    text(x, bot + 150 + k * 280, `x ${nf(x)}`, { b: 1, s: 190 });
  });

  // ---- marginal (sammanfattning) ----
  let py = 450;
  const rows = [];
  const P = (s, o = {}) => { py += o.dy ?? 0; rows.push(`<text x="${px0}" y="${py}" font-size="${o.s || 135}" font-weight="${o.b ? 700 : 400}" font-family="ui-monospace,monospace" fill="${o.c || INK}">${s}</text>`); py += o.h || 185; };
  const KV = (k, v, o = {}) => { rows.push(`<text x="${px0}" y="${py}" font-size="135" font-family="ui-monospace,monospace" fill="${INK}">${k}</text><text x="${px0 + PW - 200}" y="${py}" text-anchor="end" font-size="135" font-weight="${o.b === false ? 400 : 700}" font-family="ui-monospace,monospace" fill="${o.c || INK}">${v}</text>`); py += 175; };
  const H = (s, c) => { py += 120; rows.push(`<rect x="${px0 - 80}" y="${py - 150}" width="${PW}" height="215" fill="${c}" fill-opacity="0.12"/><text x="${px0}" y="${py}" font-size="150" font-weight="700" font-family="ui-monospace,monospace" fill="${c}">${s}</text>`); py += 250; };
  P(meta.title || "TRAPPSEKTION – TRAPPHALL", { b: 1, s: 215, h: 260 });
  P("Villa Skogstorp, Karlshamn 5:1", { s: 140 });
  P(`Sektion sedd från ${mirror ? "norr (entré till vänster)" : "söder (tillbyggnad till vänster)"}`, { s: 125 });
  P(`Mått i mm · x mäts från tillbyggnadens västra ytterkant (x 0)${meta.date ? " · " + meta.date : ""}`, { s: 115, h: 215 });
  H("PLAN 2-TRAPPAN (plan 1 → plan 2)", "#2f7d4f");
  KV("Höjd plan 1 → plan 2", nf(H2));
  KV("Trappbredd", nf(sec.sw2));
  KV("Antal stigningar", `${c2.n2} st`);
  KV("Stigning", `${df(c2.R)}`);
  KV("Raka steg, stegdjup", `${c2.straight} × ${nf(sec.G2)}`);
  if (sec.land2 > 0) KV("Avsats (1 steg under övre golv)", nf(sec.land2));
  KV("Lopp (horisontellt)", nf(c2.L));
  KV("Lutning", `${df(c2.angle)}°`);
  KV("2·stigning + stegdjup", `${nf(c2.twoRG)} (570–660)`);
  KV("Fot / topp (x)", `${nf(c2.foot)} / ${nf(c2.top)}`);
  KV("Fot in i entrén (från x " + nf(xTE) + ")", nf(c2.foot - xTE));
  if (c2.top < sec.xTB - 1) { KV("Topp väster om väggens östra yta (x " + nf(sec.xTB) + ")", nf(sec.xTB - c2.top), { c: "#c0392b" }); KV("   avsats in i bjälklaget (på den sträckan)", nf(Math.max(0, sec.t - c2.R)), { c: "#c0392b" }); }
  H("KÄLLARTRAPPAN (källare → plan 1)", "#5A7A8C");
  KV("Höjd källargolv → plan 1", nf(H1));
  KV("Antal stigningar", `${c1.n1} st`);
  KV("Stigning", `${df(c1.R)}`);
  KV("Raka steg, stegdjup", `${c1.straight} × ${nf(sec.G1)}`);
  KV("Trappbredd (ingången vid svängen)", nf(sec.sw1));
  if (c1.w > 0) { KV("Lutande steg överst, svänger totalt 90°", `${c1.w} × ${df(c1.wAngDeg)}°`); KV("   i sektionen (3 steg = trappbredden)", `${c1.w} × ${nf(c1.wd)}`);
    KV("   stegdjup gånglinje (mitt)", nf(c1.wdWalk), { c: c1.wdWalk < 230 ? "#c0392b" : INK }); KV("   stegdjup 150 från innerkant", nf(c1.wdInner), { c: c1.wdInner < 100 ? "#c0392b" : INK }); }
  KV("Lopp (horisontellt)", nf(c1.L));
  KV("Lutning, raka delen", `${df(c1.angle)}°`);
  KV("2·stigning + stegdjup", `${nf(c1.twoRG)} (570–660)`);
  KV("Fot / topp (x)", `${nf(c1.foot)} / ${nf(c1.x1)}`);
  { const d = (xTB - wTB) - c1.foot; KV(d >= 0 ? "Fot in i källarens golvyta" : "Fot innanför väggytan (x " + nf(xTB - wTB) + ")", nf(Math.abs(d))); }
  H("FRI HÖJD", "#7a2e8c");
  {
    const free1 = (P1 - t) - c1.lineAt(hLo), u = c1.under2At(c1.x1), free2 = Number.isFinite(u) ? u - P1 : NaN;
    KV("Mot plan 1-golv (krav / hålkant)", `${nf(sec.head1)} / ${nf(free1)}`, { c: free1 >= sec.head1 - 1 ? "#1f7a3a" : "#c0392b" });
    KV("Under plan 2-trappa (krav / topp)", `${nf(sec.head)} / ${Number.isFinite(free2) ? nf(free2) : "–"}`, { c: free2 >= sec.head - 1 ? "#1f7a3a" : "#c0392b" });
    KV("Mäts lodrätt från nosningslinjen", "", { b: false });
    KV("Plan 2-trappans undersida", `${nf(sec.st)} under nosning`);
    KV("Vange (sida), höjd vinkelrätt", `${nf(sec.st * Math.cos(Math.atan2(c2.R, sec.G2)))}`, { c: sec.st * Math.cos(Math.atan2(c2.R, sec.G2)) >= 190 ? "#1f7a3a" : "#c0392b" });
    KV("   smal vange, ca 45 × 200–220 mm", "dimensioneras av konstruktör");
  }
  H("HÅL OCH FÖNSTER", "#c0392b");
  KV("① Hål i plan 1-golv", `${nf(hHi - hLo)} långt`);
  KV("   läge (x)", `${nf(hLo)}–${nf(hHi)}`);
  KV("② Fönster södra vägg, underkant", `${nf(sec.winSill)} över plan 1`);
  KV("   fönsterhöjd", nf(sec.winH));
  wins.forEach((w, i) => KV(`   fönster ${i + 1} (x)`, `${nf(xTB + w.off)}–${nf(xTB + w.off + w.w)} (${nf(w.w)})`));
  if (open2) {
    H("VÄGG UNDER PLAN 2-TRAPPAN", "#1f7a3a");
    KV("Vägg från plan 1-golv upp till", "trappans undersida");
    KV("③ Öppning (vanlig, ingen dörr)", `${nf(open2.xe - open2.xw)} bred`);
    KV("   läge (x)", `${nf(open2.xw)}–${nf(open2.xe)}`);
    KV("   fri höjd östra kanten", nf(open2.ue - P1), { c: open2.ue - P1 >= sec.head - 1 ? "#1f7a3a" : "#c0392b" });
    KV("   fri höjd västra kanten", nf(open2.uw - P1));
    KV("Fönster bakom väggen", "streckade");
  }
  H("HÖJDER OCH GOLV", INK);
  KV("Källargolv → plan 1-golv", nf(H1));
  KV("Plan 1-golv → plan 2-golv", nf(H2));
  KV("Bjälklag plan 1/plan 2", nf(t));
  KV("Källarplatta", nf(kt));
  KV("Fri höjd källare (golv → undersida)", nf(H1 - t));
  KV("Tillbyggnad inv. bredd", nf(xTB - wTB - xW - wW));
  P("Utkast för granskning – mått ska verifieras av konstruktör/KA före byggstart.", { s: 112, dy: 150, c: "#9a4a3a" });
  const panel = `<rect x="${px0 - 220}" y="${Y(top - 330) - 0}" width="${PW + 120}" height="${Math.max(py, 1) + 100}" fill="#fff" stroke="${INK}" stroke-width="6" transform="translate(0,${0})" opacity="0"/>` + rows.join("");
  const hTot = Math.max(top - bot + 400, py + 400);
  const vb = `${left} 0 ${W + 400 + PW + 100} ${hTot}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="auto" viewBox="${vb}" style="width:100%;height:auto;background:#FAF8F3;border:1px solid #ddd">${g.join("")}${tx.join("")}<g>${panel}</g></svg>`;
}
