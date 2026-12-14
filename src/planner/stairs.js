// Stair section maths (mm). A stair rises toward +x. n risers, n−1 treads; the `w` treads nearest the top are
// winders (walking-line depth `wd`), the rest are straight treads of depth `G`.
// H = floor-to-floor (finished floor to finished floor), t = slab (bjälklag) thickness above the stair foot,
// head = required headroom. Slab above the stair stops where a nosing would come closer than `head`.
export const STAIR_DEFAULTS = {
  s1: { name: "Källare → Plan 1 (går nedåt åt höger, under trappa 2)", H: 2515, n: 14, w: 3, wd: 300, G: 250, t: 298, head: 2000, width: 800, land: 0 },
  s2: { name: "Plan 1 → Plan 2 (avsats ett steg under golvet)", H: 3195, n: 16, w: 0, wd: 300, G: 250, t: 298, head: 2000, width: 900, land: 900 },
  x2: 11211, x1: "", st: 200, // x2 = plan 2-trappans fot (plan-x), x1 = källartrappans topp (plan-x, tomt = automatiskt), st = trappans undersida under nosningen
};
const num = (v, d) => { const x = parseFloat(String(v).replace(",", ".").replace(/\s/g, "")); return Number.isFinite(x) ? x : d; };

export function stairCalc(p) {
  const H = num(p.H, 0), n = Math.max(2, Math.round(num(p.n, 2))), t = num(p.t, 0), head = num(p.head, 2000);
  const G = num(p.G, 250), wd = num(p.wd, 300);
  const w = Math.min(Math.max(0, Math.round(num(p.w, 0))), n - 1);
  const R = H / n;
  const depths = [];
  const land = num(p.land, 0) > 0 ? num(p.land, 0) : 0; // avsats = sista trampan, ett steg under övre golvet
  for (let k = 1; k <= n - 1; k++) {
    if (land && k === n - 1) depths.push(land);
    else depths.push(k > n - 1 - w - (land ? 1 : 0) && k <= n - 1 - (land ? 1 : 0) ? wd : G);
  }
  const X = [0]; // X[k-1] = x of riser k
  for (const d of depths) X.push(X[X.length - 1] + d);
  const L = X[n - 1]; // riser n (top riser) = start of the upper floor
  // slab edge: first nosing k (at X[k-1], height k·R) whose headroom to the slab underside is < head
  let xs = null, kFail = null;
  for (let k = 1; k <= n; k++) if (k * R + head > H - t) { kFail = k; xs = X[k - 1]; break; }
  if (xs === null) xs = L;
  const straight = n - 1 - w - (land ? 1 : 0);
  return {
    H, n, w, t, head, G, wd, land, R, depths, X, L, xs, kFail, holeLen: L - xs, straight,
    twoRG: 2 * R + G, angle: Math.atan2(R, G) * 180 / Math.PI,
    // winder steps are measured on the walking line, so they are not part of the slope; slope = straight part
    ok: { riser: R <= 190 && R >= 120, rule: 2 * R + G >= 570 && 2 * R + G <= 660, tread: G >= 230 },
  };
}

// Källartrappan går nedåt åt samma håll som trappa 2 stiger. Returnerar avståndet från trappa 2:s fot (längs trappan)
// där undersidan (nosningslinjen − st) når `head` över plan 1-golvet – det tidigaste stället källartrappans topp kan ligga.
// Räknar på den raka linjen mellan nosningarna (inte steg för steg).
export function autoDist(c2, st, head) {
  let px = 0, py = c2.R - st;
  if (py >= head) return 0;
  for (let k = 2; k <= c2.n; k++) {
    const x = c2.X[k - 1], y = k * c2.R - st;
    if (y >= head) return px + (x - px) * (head - py) / (y - py);
    px = x; py = y;
  }
  return c2.L;
}

// Section drawing (SVG string). stairs = [{c, base, x0, label}] in a shared coordinate system.
export function stairSvg(list, marks = [], anchors = [], mirror = false) {
  const ax = anchors.map((q) => q.x);
  const W = Math.max(...list.map((s) => s.x0 + s.c.L), ...ax) + 1500;
  const px = (s, X) => (s.dir < 0 ? s.x0 + s.c.L - X : s.x0 + X); // world x of local run position X (from the foot)
  const top = Math.max(...list.map((s) => s.base + s.c.H)) + 1500;
  const mx = marks.map((m) => parseFloat(String(m.from).replace(',', '.'))).filter(Number.isFinite);
  const bot = -1500, left = Math.min(...list.map((s) => s.x0), ...mx, ...ax) - 1500;
  const out = [], texts = [];
  const tx = (x) => (mirror ? left + W - x : x);
  const anchor = mirror ? 'end' : 'start';
  const Y = (y) => top - y;
  const line = (x1, y1, x2, y2, st) => out.push(`<line x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}" ${st}/>`);
  const txt = (x, y, s, o = "") => texts.push(`<text x="${tx(x)}" y="${Y(y)}" text-anchor="${anchor}" font-size="130" font-family="ui-monospace,monospace" fill="#33312E" ${o}>${s}</text>`);
  const rect = (x, y, w, h, st) => out.push(`<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" ${st}/>`);
  const slab = `fill="#C9C4BA" stroke="#33312E" stroke-width="12"`;
  const lowest = Math.min(...list.map((q) => q.base));
  // floors: collect levels
  const levels = new Map();
  for (const s of list) { levels.set(s.base, { holes: [] }); }
  for (const s of list) { const top2 = s.base + s.c.H; if (!levels.has(top2)) levels.set(top2, { holes: [] }); }
  for (const s of list) levels.get(s.base + s.c.H).holes.push(s.dir < 0 ? [s.x0, s.x0 + s.c.L - s.c.xs, s] : [s.x0 + s.c.xs, s.x0 + s.c.L, s]);
  
  for (const [lv, o] of levels) {
    const t = lv === lowest ? 150 : (list.find((s) => s.base + s.c.H === lv)?.c.t || 298);
    const y0 = lv === lowest ? lv - t : lv - t;
    let x = left; const holes = o.holes.sort((a, b) => a[0] - b[0]);
    for (const [a, b] of holes) { if (a > x) rect(x, y0, a - x, t, slab); x = b; }
    rect(x, y0, W - x, t, slab);
    line(left, lv, W, lv, `stroke="#33312E" stroke-width="6" stroke-dasharray="40 30"`);
    txt(left + 20, lv + 40, "Golv +" + Math.round(lv - lowest));
  }
  for (const s of list) {
    const { c, x0, base } = s;
    const pts = [[px(s, 0), base]];
    for (let k = 1; k <= c.n; k++) { const x = px(s, c.X[k - 1]); pts.push([x, base + k * c.R]); if (k < c.n) pts.push([px(s, c.X[k]), base + k * c.R]); }
    const poly = pts.map(([x, y]) => `${x},${Y(y)}`).join(" ");
    out.push(`<polygon points="${px(s, 0)},${Y(base)} ${poly} ${px(s, c.L)},${Y(base)}" fill="#E4EAED" stroke="#5A7A8C" stroke-width="14" stroke-linejoin="round"/>`);
    // winders shaded
    if (c.w > 0) {
      const i0 = c.n - 1 - c.w - (c.land ? 1 : 0), i1 = c.n - 1 - (c.land ? 1 : 0);
      const xa = px(s, c.X[i0]), xb = px(s, c.X[i1]);
      rect(Math.min(xa, xb), base + (c.n - c.w - (c.land ? 1 : 0)) * c.R, Math.abs(xb - xa), 40, `fill="#9a4a3a" opacity="0.5"`);
    }
    // headroom line: nosing line offset by head
    const a = [px(s, c.X[0]), base + c.R + c.head], b = [px(s, c.X[c.n - 1]), base + c.n * c.R + c.head];
    if (s.up) line(a[0], a[1], b[0], b[1], `stroke="#9a4a3a" stroke-width="8" stroke-dasharray="30 24"`);
    // hole + run dims: stairs that go up are dimensioned above the top floor, stairs that go down below the bottom floor
    const [hx1, hx2] = s.dir < 0 ? [x0, x0 + c.L - c.xs] : [x0 + c.xs, x0 + c.L];
    const up = !!s.up;
    const hy = up ? Math.max(...list.map((q) => q.base + q.c.H)) + 450 : lowest - 500;
    const ry = up ? hy + 450 : hy - 450;
    const guide = (x, y1, y2) => line(x, y1, x, y2, `stroke="#999" stroke-width="5" stroke-dasharray="20 20"`);
    const hole0 = s.base + s.c.H;
    const dimRow = (xa, xb, y, label, from) => {
      guide(xa, from, y); guide(xb, from, y);
      line(xa, y, xb, y, `stroke="#33312E" stroke-width="8"`);
      line(xa, y - 50, xa, y + 50, `stroke="#33312E" stroke-width="8"`);
      line(xb, y - 50, xb, y + 50, `stroke="#33312E" stroke-width="8"`);
      txt((xa + xb) / 2 - label.length * 38, y + (up ? 80 : -190), label);
    };
    dimRow(hx1, hx2, hy, "hål " + Math.round(c.holeLen), hole0);
    dimRow(x0, x0 + c.L, ry, "lopp " + Math.round(c.L) + " · " + s.label, up ? base + c.H : base);
    if (c.w > 0) {
      const i0 = c.n - 1 - c.w - (c.land ? 1 : 0);
      txt(Math.min(px(s, c.X[i0]), px(s, c.X[i0 + c.w])) + 40, base + (c.n - c.w - (c.land ? 1 : 0)) * c.R + 120, c.w + " lutande steg", `fill="#9a4a3a"`);
    }
    // rise dim
    line(x0 - 200, base, x0 - 200, base + c.H, `stroke="#33312E" stroke-width="8"`);
    texts.push(`<text transform="translate(${tx(x0 - 260)},${Y(base + c.H / 2)}) rotate(-90)" font-size="130" font-family="ui-monospace,monospace" fill="#33312E">${Math.round(c.H)}</text>`);
  }
  // anchors: fixed plan features { x, level 0|1|2, label }
  const lvA = [0, list[0].c.H, list[0].c.H + (list[1] ? list[1].c.H : 0)];
  anchors.forEach((q, i) => {
    const y0 = lvA[q.level] ?? 0;
    line(q.x, y0 - 100, q.x, y0 + 700, `stroke="#7a2e8c" stroke-width="10"`);
    txt(q.x + 25, y0 + 620 - (i % 2) * 150, `${q.label} ${Math.round(q.x)}`, `fill="#7a2e8c" font-size="110"`);
  });
  // markers: { label, level 0|1|2, kind "golv"|"dorr", from, to (blank = open end), h (door height) }
  const lv = [0, list[0].c.H, list[0].c.H + (list[1] ? list[1].c.H : 0)];
  const mc = { golv: "#2f7d4f", dorr: "#b06a00" };
  marks.forEach((m, i) => {
    const y0 = lv[Number(m.level)] ?? 0, col = mc[m.kind] || mc.golv;
    const a = parseFloat(String(m.from).replace(",", ".")), bRaw = parseFloat(String(m.to).replace(",", "."));
    if (!Number.isFinite(a)) return;
    const open = !Number.isFinite(bRaw);
    const b = open ? W : bRaw;
    if (m.kind === "dorr") {
      const h = parseFloat(String(m.h).replace(",", ".")) || 2100;
      out.push(`<rect x="${a}" y="${Y(y0 + h)}" width="${b - a}" height="${h}" fill="${col}" fill-opacity="0.12" stroke="${col}" stroke-width="10" stroke-dasharray="40 25"/>`);
    } else {
      rect(a, y0 - 90, b - a, 90, `fill="${col}" fill-opacity="0.55" stroke="${col}" stroke-width="8"`);
    }
    const ty = y0 + 330 + (i % 3) * 170;
    line(a, y0, a, ty - 40, `stroke="${col}" stroke-width="6" stroke-dasharray="20 15"`);
    if (!open) line(b, y0, b, ty - 40, `stroke="${col}" stroke-width="6" stroke-dasharray="20 15"`);
    txt(a + 30, ty, `${m.label || ""} ${Math.round(a)}${open ? " →" : "–" + Math.round(b) + " (" + Math.round(b - a) + ")"}`, `fill="${col}"`);
  });
  const vb = `${left} 0 ${W - left} ${top - bot}`;
  const geo = mirror ? `<g transform="translate(${left + W},0) scale(-1,1)">${out.join("")}</g>` : out.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" style="width:100%;height:auto;background:#FAF8F3;border:1px solid #ddd">${geo}${texts.join("")}</svg>`;
}

// Fasta punkter i planritningarna (plan 1-/källarkoordinater, mm; väst = lägre x). Källa: u-p1-hela / u-k-hela 2026-12-14.
export const ANCHORS = [
  { x: 5650, level: 1, label: "a23 östra yta", wall: "min" }, // vägg väster om korridoren på plan 1: hålet får inte gå förbi
  { x: 6430, level: 0, label: "gym östvägg (insida)" },
  { x: 8513, level: 0, label: "källarschakt östvägg (insida)", wall: "max" }, // källartrappans topp får inte gå förbi
];
