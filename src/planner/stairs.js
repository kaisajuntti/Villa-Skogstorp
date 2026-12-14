// Stair section maths (mm). A stair rises toward +x. n risers, n−1 treads; the `w` treads nearest the top are
// winders (walking-line depth `wd`), the rest are straight treads of depth `G`.
// H = floor-to-floor (finished floor to finished floor), t = slab (bjälklag) thickness above the stair foot,
// head = required headroom. Slab above the stair stops where a nosing would come closer than `head`.
export const STAIR_DEFAULTS = {
  s1: { name: "Källare → Plan 1", H: 2515, n: 14, w: 3, wd: 300, G: 250, t: 298, head: 2000, width: 900 },
  s2: { name: "Plan 1 → Plan 2", H: 3195, n: 16, w: 0, wd: 300, G: 250, t: 298, head: 2000, width: 900 },
  off2: 0,
};
const num = (v, d) => { const x = parseFloat(String(v).replace(",", ".").replace(/\s/g, "")); return Number.isFinite(x) ? x : d; };

export function stairCalc(p) {
  const H = num(p.H, 0), n = Math.max(2, Math.round(num(p.n, 2))), t = num(p.t, 0), head = num(p.head, 2000);
  const G = num(p.G, 250), wd = num(p.wd, 300);
  const w = Math.min(Math.max(0, Math.round(num(p.w, 0))), n - 1);
  const R = H / n;
  const depths = [];
  for (let k = 1; k <= n - 1; k++) depths.push(k > n - 1 - w ? wd : G);
  const X = [0]; // X[k-1] = x of riser k
  for (const d of depths) X.push(X[X.length - 1] + d);
  const L = X[n - 1]; // riser n (top riser) = start of the upper floor
  // slab edge: first nosing k (at X[k-1], height k·R) whose headroom to the slab underside is < head
  let xs = null, kFail = null;
  for (let k = 1; k <= n; k++) if (k * R + head > H - t) { kFail = k; xs = X[k - 1]; break; }
  if (xs === null) xs = L;
  const straight = n - 1 - w;
  return {
    H, n, w, t, head, G, wd, R, depths, X, L, xs, kFail, holeLen: L - xs, straight,
    twoRG: 2 * R + G, angle: Math.atan2(R, G) * 180 / Math.PI,
    // winder steps are measured on the walking line, so they are not part of the slope; slope = straight part
    ok: { riser: R <= 190 && R >= 120, rule: 2 * R + G >= 570 && 2 * R + G <= 660, tread: G >= 230 },
  };
}

// Section drawing (SVG string). stairs = [{c, base, x0, label}] in a shared coordinate system.
export function stairSvg(list) {
  const W = Math.max(...list.map((s) => s.x0 + s.c.L)) + 1800;
  const top = Math.max(...list.map((s) => s.base + s.c.H)) + 900;
  const bot = -700, left = -1400;
  const out = [];
  const Y = (y) => top - y;
  const line = (x1, y1, x2, y2, st) => out.push(`<line x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}" ${st}/>`);
  const txt = (x, y, s, o = "") => out.push(`<text x="${x}" y="${Y(y)}" font-size="130" font-family="ui-monospace,monospace" fill="#33312E" ${o}>${s}</text>`);
  const rect = (x, y, w, h, st) => out.push(`<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" ${st}/>`);
  const slab = `fill="#C9C4BA" stroke="#33312E" stroke-width="12"`;
  // floors: collect levels
  const levels = new Map();
  for (const s of list) { levels.set(s.base, { holes: [] }); }
  for (const s of list) { const top2 = s.base + s.c.H; if (!levels.has(top2)) levels.set(top2, { holes: [] }); }
  for (const s of list) levels.get(s.base + s.c.H).holes.push([s.x0 + s.c.xs, s.x0 + s.c.L, s]);
  const lowest = Math.min(...levels.keys());
  for (const [lv, o] of levels) {
    const t = lv === lowest ? 150 : (list.find((s) => s.base + s.c.H === lv)?.c.t || 298);
    const y0 = lv === lowest ? lv - t : lv - t;
    let x = left; const holes = o.holes.sort((a, b) => a[0] - b[0]);
    for (const [a, b] of holes) { if (a > x) rect(x, y0, a - x, t, slab); x = b; }
    rect(x, y0, W - x, t, slab);
    line(left, lv, W, lv, `stroke="#33312E" stroke-width="6" stroke-dasharray="40 30"`);
    txt(left + 20, lv + 40, "Golv +" + Math.round(lv - lowest) + "");
  }
  for (const s of list) {
    const { c, x0, base } = s;
    const pts = [[x0, base]];
    for (let k = 1; k <= c.n; k++) { const x = x0 + c.X[k - 1]; pts.push([x, base + k * c.R]); if (k < c.n) pts.push([x0 + c.X[k], base + k * c.R]); }
    const poly = pts.map(([x, y]) => `${x},${Y(y)}`).join(" ");
    out.push(`<polygon points="${x0},${Y(base)} ${poly} ${x0 + c.L},${Y(base)}" fill="#E4EAED" stroke="#5A7A8C" stroke-width="14" stroke-linejoin="round"/>`);
    // winders shaded
    if (c.w > 0) {
      const xw = x0 + c.X[c.n - 1 - c.w];
      rect(xw, base + (c.n - c.w) * c.R, c.X[c.n - 1] - c.X[c.n - 1 - c.w], 40, `fill="#9a4a3a" opacity="0.5"`);
    }
    // headroom line: nosing line offset by head
    const a = [x0 + c.X[0], base + c.R + c.head], b = [x0 + c.X[c.n - 1], base + c.n * c.R + c.head];
    line(a[0], a[1], b[0], b[1], `stroke="#9a4a3a" stroke-width="8" stroke-dasharray="30 24"`);
    // hole marker
    const hx1 = x0 + c.xs, hx2 = x0 + c.L, hy = base + c.H + 260;
    line(hx1, hy, hx2, hy, `stroke="#33312E" stroke-width="8"`);
    line(hx1, hy - 50, hx1, hy + 50, `stroke="#33312E" stroke-width="8"`);
    line(hx2, hy - 50, hx2, hy + 50, `stroke="#33312E" stroke-width="8"`);
    txt((hx1 + hx2) / 2 - 330, hy + 70, "hål " + Math.round(c.holeLen) + "");
    // total run
    const ry = base - 260;
    line(x0, ry, x0 + c.L, ry, `stroke="#33312E" stroke-width="8"`);
    txt(x0 + c.L / 2 - 420, ry - 160, "lopp " + Math.round(c.L) + "  ·  " + s.label);
    // rise dim
    line(x0 - 200, base, x0 - 200, base + c.H, `stroke="#33312E" stroke-width="8"`);
    out.push(`<text transform="translate(${x0 - 260},${Y(base + c.H / 2)}) rotate(-90)" font-size="130" font-family="ui-monospace,monospace" fill="#33312E">${Math.round(c.H)}</text>`);
  }
  const vb = `${left} 0 ${W - left} ${top - bot}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" style="width:100%;height:auto;background:#FAF8F3;border:1px solid #ddd">${out.join("")}</svg>`;
}
