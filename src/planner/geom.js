// Shared plan geometry for the planner and the static SVG/PDF renderer:
// opening geometry, anchored dimension lines and room areas (m²) computed from the walls.
export const WALL = 200;
// A room boundary ("rumsgräns", wall with `sep`) is drawn as a dashed line and only
// separates areas; it blocks the area fill with this nominal thickness.
export const SEP_T = 10;

export function wallGeom(wall, rw, rl) {
  switch (wall) {
    case "N": return { A: [0, 0], along: [1, 0], inward: [0, 1], L: rw };
    case "S": return { A: [0, rl], along: [1, 0], inward: [0, -1], L: rw };
    case "W": return { A: [0, 0], along: [0, 1], inward: [1, 0], L: rl };
    case "E": return { A: [rw, 0], along: [0, 1], inward: [-1, 0], L: rl };
    default: return null;
  }
}

// Unified opening geometry: room wall (o.wall) or freeform wall segment (o.wallId, o.seg).
// Band across the wall = e0..e1 along `inward` (room wall: -WALL..0, freeform: ±T/2).
export function openGeom(o, room, walls) {
  if (o.wallId != null) {
    const w = (walls || []).find((x) => x.id === o.wallId);
    if (!w || !w.pts[o.seg] || !w.pts[o.seg + 1]) return null;
    const A = w.pts[o.seg], B = w.pts[o.seg + 1];
    const dx = B[0] - A[0], dy = B[1] - A[1];
    const L = Math.hypot(dx, dy) || 1;
    const along = [dx / L, dy / L];
    const T = w.w ?? WALL;
    return { A: [A[0], A[1]], along, inward: [-along[1], along[0]], L, T, e0: -T / 2, e1: T / 2, free: true };
  }
  const g = wallGeom(o.wall, room.w, room.l);
  return g ? { ...g, T: WALL, e0: -WALL, e1: 0, free: false } : null;
}

// ---------- snap candidates with anchors ----------
// A dimension end that was snapped to a feature keeps a reference to it (`ra` / `rb`), so the
// dimension follows when the wall, opening, object or room size changes.
//   { k:"rc", fx, fy }               room corner / edge midpoint
//   { k:"it", id, fx, fy }           furniture point
//   { k:"wv", id, i }                freeform wall vertex (centre line)
//   { k:"wf", id, seg, end, n }      freeform wall face corner (end 0 = A, 1 = B; n = ±1 side)
//   { k:"wp", id, seg, t, n }        point on a freeform wall face, t mm from A along the segment
//   { k:"op", id, end, f }           opening edge (end 0 = start, 1 = end; f = 0 / 1 across the band)
export function anchorPt(ref, { room, walls = [], items = [], openings = [] }) {
  if (!ref) return null;
  if (ref.k === "rc") return [ref.fx * room.w, ref.fy * room.l];
  if (ref.k === "it") {
    const it = items.find((x) => x.id === ref.id);
    return it ? [it.x + ref.fx * it.w, it.y + ref.fy * it.h] : null;
  }
  if (ref.k === "wv") {
    const w = walls.find((x) => x.id === ref.id);
    return w && w.pts[ref.i] ? [w.pts[ref.i][0], w.pts[ref.i][1]] : null;
  }
  if (ref.k === "wf") {
    const w = walls.find((x) => x.id === ref.id);
    if (!w || !w.pts[ref.seg] || !w.pts[ref.seg + 1]) return null;
    const A = w.pts[ref.seg], B = w.pts[ref.seg + 1];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, h = (w.w ?? WALL) / 2 * ref.n;
    const P = ref.end ? B : A;
    return [P[0] - uy * h, P[1] + ux * h];
  }
  if (ref.k === "wp") {
    const w = walls.find((x) => x.id === ref.id);
    if (!w || !w.pts[ref.seg] || !w.pts[ref.seg + 1]) return null;
    const A = w.pts[ref.seg], B = w.pts[ref.seg + 1];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, h = (w.w ?? WALL) / 2 * ref.n;
    const t = Math.max(0, Math.min(L, ref.t));
    return [A[0] + ux * t - uy * h, A[1] + uy * t + ux * h];
  }
  if (ref.k === "op") {
    const o = openings.find((x) => x.id === ref.id);
    const g = o && openGeom(o, room, walls);
    if (!g) return null;
    const d = ref.end ? o.pos + o.len : o.pos, e = g.e0 + (ref.f || 0) * (g.e1 - g.e0);
    return [g.A[0] + g.along[0] * d + g.inward[0] * e, g.A[1] + g.along[1] * d + g.inward[1] * e];
  }
  return null;
}

export function snapCandidates({ room, walls = [], items = [], openings = [] }) {
  const c = [];
  const add = (ref, ctx) => { const p = anchorPt(ref, ctx); if (p) c.push({ p, ref }); };
  const ctx = { room, walls, items, openings };
  if (room.frame !== false)
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) add({ k: "rc", fx, fy }, ctx);
  for (const it of items)
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0.5, 0.5]]) add({ k: "it", id: it.id, fx, fy }, ctx);
  for (const w of walls) {
    (w.pts || []).forEach((_, i) => add({ k: "wv", id: w.id, i }, ctx));
    if (w.sep) continue;
    for (let s = 0; s < (w.pts || []).length - 1; s++)
      for (const end of [0, 1]) for (const n of [-1, 1]) add({ k: "wf", id: w.id, seg: s, end, n }, ctx);
  }
  for (const o of openings)
    for (const end of [0, 1]) for (const f of [0, 1]) add({ k: "op", id: o.id, end, f }, ctx);
  return c;
}

// Nearest point on a wall face (when no corner/edge is close): lets a measurement start
// anywhere along a wall and still follow it.
export function faceSnap({ walls = [] }, p, tol) {
  let best = null, bestD = tol;
  for (const w of walls) {
    if (w.sep || !w.pts) continue;
    const h = (w.w ?? WALL) / 2;
    for (let s = 0; s < w.pts.length - 1; s++) {
      const A = w.pts[s], B = w.pts[s + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (!L) continue;
      const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
      const t = (p[0] - A[0]) * ux + (p[1] - A[1]) * uy;
      if (t < 0 || t > L) continue;
      const d = -(p[0] - A[0]) * uy + (p[1] - A[1]) * ux; // signed distance from the centre line
      for (const n of [-1, 1]) {
        const e = Math.abs(d - n * h);
        if (e < bestD) { bestD = e; best = { p: [A[0] + ux * t - uy * h * n, A[1] + uy * t + ux * h * n], d: e, ref: { k: "wp", id: w.id, seg: s, t: Math.round(t), n } }; }
      }
    }
  }
  return best;
}


// Axis-aligned straight wall (2 points): { v: vertical?, c: centre-line coordinate (x if vertical, else y), t: thickness,
// lo/hi: its two faces, a0/a1: span along the wall }. null for diagonal / multi-point walls.
export function wallAxis(w) {
  if (!w?.pts || w.pts.length !== 2) return null;
  const [A, B] = w.pts, t = w.w ?? WALL;
  const v = Math.abs(A[0] - B[0]) < 1, h = Math.abs(A[1] - B[1]) < 1;
  if (!v && !h) return null;
  const c = v ? (A[0] + B[0]) / 2 : (A[1] + B[1]) / 2;
  const q = v ? [A[1], B[1]] : [A[0], B[0]];
  return { v, c, t, lo: c - t / 2, hi: c + t / 2, a0: Math.min(...q), a1: Math.max(...q) };
}
// Faces of other (real, not rumsgräns) parallel wall segments that overlap this wall's span – used for clear distances and the magnet.
export function parallelFaces(walls, w) {
  const ax = wallAxis(w); if (!ax) return [];
  const out = [];
  for (const o of walls) {
    if (o.id === w.id || o.sep || !o.pts) continue;
    const t = o.w ?? WALL;
    for (let i = 0; i < o.pts.length - 1; i++) {
      const A = o.pts[i], B = o.pts[i + 1];
      const v = Math.abs(A[0] - B[0]) < 1, h = Math.abs(A[1] - B[1]) < 1;
      if ((ax.v && !v) || (!ax.v && !h)) continue;
      const c = v ? (A[0] + B[0]) / 2 : (A[1] + B[1]) / 2;
      const q = v ? [A[1], B[1]] : [A[0], B[0]], a0 = Math.min(...q), a1 = Math.max(...q);
      if (Math.min(a1, ax.a1) - Math.max(a0, ax.a0) < 20) continue;
      out.push({ lo: c - t / 2, hi: c + t / 2 });
    }
  }
  return out;
}
// Clear distance from this wall's faces to the nearest parallel wall face on each side: { lo: { d, ref }, hi: { d, ref } }.
export function wallClear(walls, w) {
  const ax = wallAxis(w); if (!ax) return null;
  let lo = null, hi = null;
  for (const f of parallelFaces(walls, w)) {
    if (f.hi <= ax.lo + 0.5) { const d = ax.lo - f.hi; if (!lo || d < lo.d) lo = { d, ref: f.hi }; }
    if (f.lo >= ax.hi - 0.5) { const d = f.lo - ax.hi; if (!hi || d < hi.d) hi = { d, ref: f.lo }; }
  }
  return { lo, hi };
}
// Move an axis-aligned wall so its centre line is at `c` (new coordinate on the wall's normal axis).
export function wallSetCentre(w, c) {
  const ax = wallAxis(w); if (!ax) return w;
  return { ...w, pts: w.pts.map(([x, y]) => (ax.v ? [c, y] : [x, c])) };
}
// Dragging an axis-aligned wall across its normal: the faces (not the centre line) snap – to other walls' faces
// (within tol), else to the 50 mm grid. Returns the new centre coordinate.
export function wallDragCentre(walls, w, rawC, tol = 40, grid = 50, free = false) {
  const ax = wallAxis(w); if (!ax) return rawC;
  const lo = rawC - ax.t / 2, hi = rawC + ax.t / 2;
  if (free) return Math.round(rawC);
  let best = null;
  for (const f of parallelFaces(walls, w)) for (const [mine, theirs] of [[lo, f.hi], [lo, f.lo], [hi, f.hi], [hi, f.lo]]) {
    const d = Math.abs(mine - theirs); if (d <= tol && (!best || d < best.d)) best = { d, c: rawC + (theirs - mine) };
  }
  if (best) return best.c;
  return Math.round(lo / grid) * grid + ax.t / 2;
}


// Dragging a wall's corner handle. A wall end whose segment is axis-aligned STAYS straight: only the coordinate along
// the wall moves (it snaps to the faces/centre of the perpendicular walls it runs into, else the grid); the cross
// coordinate is kept exactly. Other points snap each coordinate to nearby wall faces, else the grid. `free` = 1 mm.
export function wallPtDrag(walls, w, idx, px, py, tol = 40, grid = 50, free = false) {
  const pts = w.pts, last = pts.length - 1;
  const xs = [], ys = []; // candidate lines: { c, a0, a1 } (c = coordinate, a0..a1 = span on the other axis)
  for (const o of walls) {
    if (o.id === w.id || !o.pts) continue;
    const t = o.w ?? WALL;
    for (let i = 0; i < o.pts.length - 1; i++) {
      const A = o.pts[i], B = o.pts[i + 1];
      const v = Math.abs(A[0] - B[0]) < 1, h = Math.abs(A[1] - B[1]) < 1;
      if (v) { const c = (A[0] + B[0]) / 2, a0 = Math.min(A[1], B[1]) - t / 2, a1 = Math.max(A[1], B[1]) + t / 2; for (const k of [c - t / 2, c, c + t / 2]) xs.push({ c: k, a0, a1 }); }
      if (h) { const c = (A[1] + B[1]) / 2, a0 = Math.min(A[0], B[0]) - t / 2, a1 = Math.max(A[0], B[0]) + t / 2; for (const k of [c - t / 2, c, c + t / 2]) ys.push({ c: k, a0, a1 }); }
    }
  }
  const pick = (raw, cands, other) => {
    if (free) return Math.round(raw);
    let best = null;
    for (const f of cands) { if (other != null && (other < f.a0 - 1 || other > f.a1 + 1)) continue; const d = Math.abs(f.c - raw); if (d <= tol && (!best || d < best.d)) best = { d, c: f.c }; }
    return best ? best.c : Math.round(raw / grid) * grid;
  };
  // neighbour point of an end → is the end segment axis-aligned?
  if (idx === 0 || idx === last) {
    const nb = pts[idx === 0 ? 1 : last - 1], me = pts[idx];
    if (Math.abs(nb[0] - me[0]) < 1) return [me[0], pick(py, ys, me[0])];   // vertical wall: keep x, move y
    if (Math.abs(nb[1] - me[1]) < 1) return [pick(px, xs, me[1]), me[1]];   // horizontal wall: keep y, move x
  }
  return [pick(px, xs, py), pick(py, ys, px)];
}


// Wall width labels ("Visa väggbredd"): one label per wall, in mm, on the longest solid piece (openings cut out),
// written along the wall. Thick walls (≥ 90 mm) carry the number inside (paper colour on the poché); thin walls get it
// beside the wall. Returns [{ x, y, ang, text, size, inside }]; skipped when the piece is too short for the text.
export function wallWidthLabels(walls = [], openings = []) {
  const out = [];
  for (const w of walls) {
    if (!w.pts || w.pts.length < 2 || w.sep) continue;
    const T = w.w ?? WALL; let best = null;
    for (let i = 0; i < w.pts.length - 1; i++) {
      const A = w.pts[i], B = w.pts[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
      if (L < 1) continue;
      const ops = openings.filter((o) => o.wallId === w.id && o.seg === i).sort((a, b) => a.pos - b.pos);
      const pieces = []; let cur = 0;
      for (const o of ops) { if (o.pos > cur) pieces.push([cur, o.pos]); cur = Math.max(cur, o.pos + o.len); }
      if (cur < L) pieces.push([cur, L]);
      for (const [a, b] of pieces) if (!best || b - a > best.len) best = { len: b - a, mid: (a + b) / 2, A, ux: dx / L, uy: dy / L };
    }
    if (!best) continue;
    const text = String(Math.round(T)), inside = T >= 90, size = inside ? Math.min(100, T * 0.55) : 55;
    if (best.len < text.length * size * 0.62 + 80) continue;
    let ang = Math.atan2(best.uy, best.ux) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
    let x = best.A[0] + best.ux * best.mid, y = best.A[1] + best.uy * best.mid;
    if (!inside) { const r = ang * Math.PI / 180, off = T / 2 + size * 0.8; x += Math.sin(r) * off; y -= Math.cos(r) * off; }
    out.push({ x: Math.round(x), y: Math.round(y), ang: Math.round(ang * 10) / 10, text, size, inside });
  }
  return out;
}

// Magnet for dragging an object: snaps its edges flush to nearby wall faces and to other objects' edges
// (within `tol` mm), so furniture ends up exactly against walls instead of on an absolute 50 mm grid.
// Returns { x, y, hx, hy } – hx/hy tell whether that axis snapped to a feature.
export function edgeMagnet({ walls = [], items = [] }, it, x, y, tol = 40) {
  const vx = [], hy = []; // vertical lines { c, lo, hi } (x = c, spans y lo..hi) and horizontal ones
  for (const w of walls) {
    if (w.sep || !w.pts) continue;
    const h = (w.w ?? WALL) / 2;
    for (let s = 0; s < w.pts.length - 1; s++) {
      const A = w.pts[s], B = w.pts[s + 1];
      if (Math.abs(A[0] - B[0]) < 1) { const lo = Math.min(A[1], B[1]) - h, hi = Math.max(A[1], B[1]) + h; vx.push({ c: A[0] - h, lo, hi }, { c: A[0] + h, lo, hi }); }
      else if (Math.abs(A[1] - B[1]) < 1) { const lo = Math.min(A[0], B[0]) - h, hi = Math.max(A[0], B[0]) + h; hy.push({ c: A[1] - h, lo, hi }, { c: A[1] + h, lo, hi }); }
    }
  }
  for (const o of items) {
    if (o.id === it.id) continue;
    vx.push({ c: o.x, lo: o.y, hi: o.y + o.h }, { c: o.x + o.w, lo: o.y, hi: o.y + o.h });
    hy.push({ c: o.y, lo: o.x, hi: o.x + o.w }, { c: o.y + o.h, lo: o.x, hi: o.x + o.w });
  }
  const pick = (lines, a, len, b, blen) => {
    let best = null, bd = tol + 1;
    for (const l of lines) {
      if (b + blen < l.lo - 5 || b > l.hi + 5) continue; // only features the object actually runs along
      for (const d of [l.c - a, l.c - (a + len)]) if (Math.abs(d) < bd) { bd = Math.abs(d); best = a + d; }
    }
    return best;
  };
  const nx = pick(vx, x, it.w, y, it.h), ny = pick(hy, y, it.h, x, it.w);
  return { x: nx ?? x, y: ny ?? y, hx: nx != null, hy: ny != null };
}


// ---------- befintliga väggar (bevaras): w.bef = "sten" | "tra" ----------
// Drawn as a hatched fill with a thin ink edge on top of the normal black wall, so existing walls that
// stay look different from walls that are rebuilt.
export const BEF = { sten: { label: "Befintlig sten", bg: "#DAD3C5", ln: "#6D675B", ang: 45, gap: 70 }, tra: { label: "Befintlig trä", bg: "#EBDDC2", ln: "#8B6B3B", ang: -45, gap: 110 } };
export const befDefsSvg = () => Object.entries(BEF).map(([k, d]) =>
  `<pattern id="vsbef-${k}" width="${d.gap}" height="${d.gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${d.ang})">` +
  `<rect width="${d.gap}" height="${d.gap}" fill="${d.bg}"/><line x1="0" y1="0" x2="0" y2="${d.gap}" stroke="${d.ln}" stroke-width="12"/></pattern>`).join("");
// Overlay line pieces [x1, y1, x2, y2, width, kind] for one wall (openings cut out), inset BEF_EDGE from each side.
export const BEF_EDGE = 18;
export function befOverlay(w, openings = []) {
  if (!w.bef || !BEF[w.bef] || w.sep || !w.pts) return [];
  const T = w.w ?? WALL, out = [];
  if (T <= BEF_EDGE * 2 + 10) return out;
  for (let i = 0; i < w.pts.length - 1; i++) {
    const A = w.pts[i], B = w.pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
    const ops = openings.filter((o) => o.wallId === w.id && o.seg === i).sort((a, b) => a.pos - b.pos);
    const segs = []; let cur = 0;
    for (const o of ops) { if (o.pos > cur) segs.push([cur, o.pos]); cur = Math.max(cur, o.pos + o.len); }
    if (cur < L) segs.push([cur, L]);
    for (const [a, b] of segs) out.push([A[0] + ux * a, A[1] + uy * a, A[0] + ux * b, A[1] + uy * b, T - BEF_EDGE * 2, w.bef]);
  }
  return out;
}

// ---------- dimension lines ----------
// dm = { id, a, b, off, ra?, rb?, ax?: "x"|"y", lt?, ls? }. `ax` keeps a dimension horizontal ("x")
// or vertical ("y") when its anchors move; `lt` slides the label along the line, `ls: -1` puts it on
// the other side of the line (short chain pieces).
export function resolveDim(dm, ctx) {
  const a = anchorPt(dm.ra, ctx) || dm.a, b = anchorPt(dm.rb, ctx) || dm.b;
  return { ...dm, a: [Math.round(a[0]), Math.round(a[1])], b: [Math.round(b[0]), Math.round(b[1])] };
}
export const resolveDims = (dims, ctx) => (dims || []).filter((d) => d.a && d.b).map((d) => resolveDim(d, ctx));

// Drawing geometry of a (resolved) dimension: measured points, the offset dimension line,
// its length and where/how the label sits (always readable: never upside down).
export function dimGeom(dm) {
  const a = dm.a;
  const b = dm.ax === "x" ? [dm.b[0], a[1]] : dm.ax === "y" ? [a[0], dm.b[1]] : dm.b;
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const off = dm.off || 0;
  const a2 = [a[0] + nx * off, a[1] + ny * off], b2 = [b[0] + nx * off, b[1] + ny * off];
  const lt = dm.lt || 0, s = (off >= 0 ? 1 : -1) * (dm.ls === -1 ? -1 : 1);
  const lab = [(a2[0] + b2[0]) / 2 + ux * lt + nx * s * 95, (a2[1] + b2[1]) / 2 + uy * lt + ny * s * 95];
  let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (ang > 90.5) ang -= 180; else if (ang <= -89.5) ang += 180;
  return { a, b, a2, b2, ext: [dm.a, dm.b], L: Math.round(L), lab, ang, n: [nx, ny] };
}

// Bounding box [x0, y0, x1, y1] of resolved dimension lines incl. labels (to fit the view).
export function dimsBounds(dims) {
  let b = null;
  for (const d of dims) {
    const g = dimGeom(d);
    for (const [x, y] of [g.a2, g.b2, g.lab, ...g.ext]) {
      if (!b) b = [x, y, x, y];
      b = [Math.min(b[0], x - 200), Math.min(b[1], y - 200), Math.max(b[2], x + 200), Math.max(b[3], y + 200)];
    }
  }
  return b;
}

// ---------- room areas ----------
// Every wall as a band: centre segment A→B with thickness T (butt ends). Rectangle room walls
// sit outside the interior and overlap at the corners, freeform polylines get corner squares.
// Focus mode: the dim mask must also spare the *whole thickness* of the walls around the focused rooms (a wall thicker
// than the 330 mm pad would otherwise be cut through by the mask edge). Returns centre-line pieces [x1,y1,x2,y2,T]:
// every wall band clipped to each focused rect grown by half the wall thickness + 40 mm.
export function focusWallPieces(room, walls, rects) {
  const out = [];
  for (const b of wallBands(room, walls)) {
    for (const r of rects) {
      const g = b.T / 2 + 40, [x0, y0, x1, y1] = [r[0] - g, r[1] - g, r[2] + g, r[3] + g];
      const dx = b.B[0] - b.A[0], dy = b.B[1] - b.A[1];
      let t0 = 0, t1 = 1, ok = true;
      for (const [p, q] of [[-dx, b.A[0] - x0], [dx, x1 - b.A[0]], [-dy, b.A[1] - y0], [dy, y1 - b.A[1]]]) {
        if (p === 0) { if (q < 0) ok = false; continue; }
        const t = q / p;
        if (p < 0) { if (t > t1) ok = false; else if (t > t0) t0 = t; } else { if (t < t0) ok = false; else if (t < t1) t1 = t; }
      }
      if (ok && t1 > t0) out.push([b.A[0] + dx * t0, b.A[1] + dy * t0, b.A[0] + dx * t1, b.A[1] + dy * t1, b.T]);
    }
  }
  return out;
}
export function wallBands(room, walls) {
  const out = [];
  if (room && room.frame !== false) {
    const W = WALL, h = W / 2, rw = room.w, rl = room.l;
    out.push({ A: [-W, -h], B: [rw + W, -h], T: W }, { A: [-W, rl + h], B: [rw + W, rl + h], T: W },
      { A: [-h, -W], B: [-h, rl + W], T: W }, { A: [rw + h, -W], B: [rw + h, rl + W], T: W });
  }
  for (const w of walls || []) {
    const pts = w.pts || [];
    const T = w.sep ? SEP_T : (w.w ?? WALL);
    for (let i = 0; i < pts.length - 1; i++) out.push({ A: pts[i], B: pts[i + 1], T });
    for (let i = 1; i < pts.length - 1; i++) out.push({ A: [pts[i][0] - T / 2, pts[i][1]], B: [pts[i][0] + T / 2, pts[i][1]], T });
  }
  return out.filter((b) => b.A[0] !== b.B[0] || b.A[1] !== b.B[1]);
}

// Area grid: cell borders at every wall face (exact for straight, axis-parallel walls) plus a
// 100 mm grid when a wall is diagonal. Openings count as closed, so a door closes the room.
export function areaGrid(room, walls) {
  const bands = wallBands(room, walls).map((b) => {
    const dx = b.B[0] - b.A[0], dy = b.B[1] - b.A[1], L = Math.hypot(dx, dy);
    return { ...b, ux: dx / L, uy: dy / L, L, diag: Math.abs(dx) > 1e-9 && Math.abs(dy) > 1e-9 };
  });
  if (!bands.length) return null;
  const xs = new Set(), ys = new Set();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, diag = false;
  for (const b of bands) {
    const h = b.T / 2, cs = [];
    for (const P of [b.A, b.B]) for (const s of [-1, 1]) cs.push([P[0] - b.uy * h * s, P[1] + b.ux * h * s]);
    if (Math.abs(b.ux) > 1e-9 && Math.abs(b.uy) > 1e-9) diag = true;
    for (const [x, y] of cs) { xs.add(Math.round(x * 10) / 10); ys.add(Math.round(y * 10) / 10); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  x0 -= 100; y0 -= 100; x1 += 100; y1 += 100;
  xs.add(x0); xs.add(x1); ys.add(y0); ys.add(y1);
  if (diag) {
    for (let x = Math.ceil(x0 / 100) * 100; x < x1; x += 100) xs.add(x);
    for (let y = Math.ceil(y0 / 100) * 100; y < y1; y += 100) ys.add(y);
  }
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b);
  const nx = X.length - 1, ny = Y.length - 1;
  const blocked = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const cy = (Y[j] + Y[j + 1]) / 2;
    for (let i = 0; i < nx; i++) {
      const cx = (X[i] + X[i + 1]) / 2;
      const r = Math.hypot(X[i + 1] - X[i], Y[j + 1] - Y[j]) / 2;
      for (const b of bands) {
        const rx = cx - b.A[0], ry = cy - b.A[1];
        const t = rx * b.ux + ry * b.uy, d = -rx * b.uy + ry * b.ux;
        // 1 mm tolerance: walls that meet at half-millimetre faces leave no hairline gap for the fill;
        // a diagonal wall blocks every cell it touches (a thin one could slip between cell centres)
        const e = b.diag ? r : 1;
        if (t > -e && t < b.L + e && Math.abs(d) < b.T / 2 + e) { blocked[j * nx + i] = 1; break; }
      }
    }
  }
  return { X, Y, nx, ny, blocked };
}

// Area (m²) of the enclosed region around (x, y); null when the point is in a wall or the
// region is open to the outside.
export function areaAt(grid, x, y) {
  if (!grid) return null;
  const { X, Y, nx, ny, blocked } = grid;
  const find = (A, v) => { let lo = 0, hi = A.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= v) lo = m; else hi = m - 1; } return lo; };
  if (x <= X[0] || x >= X[nx] || y <= Y[0] || y >= Y[ny]) return null;
  const i0 = find(X, x), j0 = find(Y, y);
  if (blocked[j0 * nx + i0]) return null;
  const seen = new Uint8Array(nx * ny), stack = [j0 * nx + i0];
  seen[stack[0]] = 1;
  let area = 0;
  while (stack.length) {
    const c = stack.pop(), i = c % nx, j = (c - i) / nx;
    if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) return null; // leaked outside
    area += (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]);
    for (const n of [c - 1, c + 1, c - nx, c + nx]) if (!seen[n] && !blocked[n]) { seen[n] = 1; stack.push(n); }
  }
  return area / 1e6;
}

// Room area classes for the floor summary (SS 21054): BOA boarea, BIA biarea, EJ = not counted (e.g. the
// stairwell on the upper floor – a stair counts on the floor it starts from), UTE = outdoors (balkong, terrass):
// its m² is shown, and a wall towards it is an outer wall (not counted, like a wall towards the outside).
export const AREA_KINDS = [["boa", "BOA"], ["bia", "BIA"], ["ej", "Räknas ej"], ["ute", "Ute"]];

// Floor summary: m² per room label plus BOA/BIA totals the way SS 21054 measures them – to the inside of the
// outer walls, interior walls included (a wall between two counted rooms is split half/half; a wall towards the
// outside or an unlabelled space such as a krypgrund is not counted).
export function areaSummary(grid, areas) {
  if (!grid || !areas?.length) return null;
  const { X, Y, nx, ny, blocked } = grid;
  const find = (A, v) => { let lo = 0, hi = A.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= v) lo = m; else hi = m - 1; } return lo; };
  // label every free region (a region touching the grid border is the outside) and find each wall cell's two
  // neighbouring regions across its thinner direction – cached per grid, labels only pick kinds
  const { reg, regArea, regOut, wallCells } = gridRegions(grid);
  const kindOf = new Map(), byArea = {}, sum = { boa: 0, bia: 0, ej: 0, ute: 0 }, rooms = { boa: 0, bia: 0, ej: 0, ute: 0 }, walls = { boa: 0, bia: 0, ej: 0, ute: 0 };
  for (const ar of areas) {
    const x = ar.x, y = ar.y;
    if (x <= X[0] || x >= X[nx] || y <= Y[0] || y >= Y[ny]) { byArea[ar.id] = null; continue; }
    const r = reg[find(Y, y) * nx + find(X, x)];
    if (r < 0 || regOut[r]) { byArea[ar.id] = null; continue; }
    byArea[ar.id] = regArea[r] / 1e6;
    if (!kindOf.has(r)) { const k = ar.kind || "boa"; kindOf.set(r, k); rooms[k] += regArea[r] / 1e6; }
  }
  // `extra: [{x,y}]` on a label = further closed spaces that belong to the same room (e.g. a pantry behind a door):
  // their m² are added to the label and counted with its kind
  for (const ar of areas) {
    if (!ar.extra?.length || byArea[ar.id] == null) continue;
    const k = ar.kind || "boa";
    for (const e of ar.extra) {
      if (e.x <= X[0] || e.x >= X[nx] || e.y <= Y[0] || e.y >= Y[ny]) continue;
      const r2 = reg[find(Y, e.y) * nx + find(X, e.x)];
      if (r2 < 0 || regOut[r2] || kindOf.has(r2)) continue;
      kindOf.set(r2, k); rooms[k] += regArea[r2] / 1e6; byArea[ar.id] += regArea[r2] / 1e6;
    }
  }
  for (const [ra, rb, a] of wallCells) {
    const ka = kindOf.get(ra), kb = kindOf.get(rb);
    if (!ka || !kb || ka === "ute" || kb === "ute") continue; // towards the outside / an unlabelled space: measured to the inside face
    walls[ka] += a / 2e6; walls[kb] += a / 2e6;
  }
  for (const k of Object.keys(sum)) sum[k] = rooms[k] + walls[k];
  return { byArea, sum, rooms, walls };
}
const regionCache = new WeakMap();
function gridRegions(grid) {
  if (!regionCache.has(grid)) {
    const { X, Y, nx } = grid;
    regionCache.set(grid, regions(grid, (c) => { const i = c % nx, j = (c - i) / nx; return (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]); }));
  }
  return regionCache.get(grid);
}

// Index of the closed room region at (x, y), or -1 (in a wall, outside, or open to the outside).
export function regionAt(grid, x, y) {
  if (!grid) return -1;
  const { X, Y, nx, ny } = grid;
  if (x <= X[0] || x >= X[nx] || y <= Y[0] || y >= Y[ny]) return -1;
  const find = (A, v) => { let lo = 0, hi = A.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= v) lo = m; else hi = m - 1; } return lo; };
  const { reg, regOut } = gridRegions(grid);
  const r = reg[find(Y, y) * nx + find(X, x)];
  return r < 0 || regOut[r] ? -1 : r;
}

// m² of a region index from regionAt (0 for -1).
export function regionArea(grid, r) {
  return grid && r >= 0 ? gridRegions(grid).regArea[r] / 1e6 : 0;
}

// The regions as rectangles [x0, y0, x1, y1] (row runs, stacked runs merged), grown by pad mm –
// for highlighting a room or masking everything around a focused one.
export function regionRects(grid, regIds, pad = 0) {
  if (!grid || !regIds.length) return [];
  const { X, Y, nx, ny } = grid, { reg } = gridRegions(grid), want = new Set(regIds);
  let open = new Map(); const out = [];
  for (let j = 0; j < ny; j++) {
    const next = new Map();
    for (let i = 0; i < nx; i++) {
      if (!want.has(reg[j * nx + i])) continue;
      let k = i; while (k + 1 < nx && want.has(reg[j * nx + k + 1])) k++;
      const key = i + ":" + k, prev = open.get(key);
      if (prev) { prev[3] = Y[j + 1]; next.set(key, prev); open.delete(key); }
      else next.set(key, [X[i], Y[j], X[k + 1], Y[j + 1]]);
      i = k;
    }
    for (const r of open.values()) out.push(r);
    open = next;
  }
  for (const r of open.values()) out.push(r);
  return out.map(([a, b, c, d]) => [a - pad, b - pad, c + pad, d + pad]);
}
function regions(grid, cellA) {
  const { X, Y, nx, ny, blocked } = grid;
  const reg = new Int32Array(nx * ny).fill(-1), regArea = [], regOut = [];
  for (let s = 0; s < nx * ny; s++) {
    if (blocked[s] || reg[s] >= 0) continue;
    const r = regArea.length; let a = 0, out = false; const st = [s]; reg[s] = r;
    while (st.length) {
      const c = st.pop(), i = c % nx, j = (c - i) / nx;
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) out = true;
      a += cellA(c);
      for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, j > 0 ? c - nx : -1, j < ny - 1 ? c + nx : -1])
        if (n >= 0 && !blocked[n] && reg[n] < 0) { reg[n] = r; st.push(n); }
    }
    regArea.push(a); regOut.push(out);
  }
  // wall cells: the nearest free cell on each side, across the thinner direction of the wall
  const wallCells = [];
  const side = (c, d, max) => { let k = c + d, n = 0; while (n++ < max && k >= 0 && k < nx * ny && blocked[k]) k += d; return k >= 0 && k < nx * ny && !blocked[k] ? k : -1; };
  for (let c = 0; c < nx * ny; c++) {
    if (!blocked[c]) continue;
    const i = c % nx, l = side(c, -1, i), r = side(c, 1, nx - 1 - i), u = side(c, -nx, ny), d = side(c, nx, ny);
    const sx = l >= 0 && r >= 0 && Math.floor(l / nx) === Math.floor(c / nx) && Math.floor(r / nx) === Math.floor(c / nx) ? X[r % nx] - X[l % nx + 1] : Infinity;
    const sy = u >= 0 && d >= 0 ? Y[Math.floor(d / nx)] - Y[Math.floor(u / nx) + 1] : Infinity;
    if (sx === Infinity && sy === Infinity) continue;
    const [a, b] = sx <= sy ? [l, r] : [u, d];
    wallCells.push([reg[a], reg[b], cellA(c)]);
  }
  return { reg, regArea, regOut, wallCells };
}

// Lines of the floor summary box drawn under the plan (planner + PDF).
export function areaLegend(sm) {
  if (!sm) return [];
  const f = (v) => v.toFixed(1).replace(".", ",") + " m²";
  const out = [{ t: "BOA " + f(sm.sum.boa), big: true }];
  if (sm.sum.bia > 0.05) out.push({ t: "BIA " + f(sm.sum.bia), big: true });
  out.push({ t: `rum ${f(sm.rooms.boa + sm.rooms.bia)} + innerväggar ${f(sm.walls.boa + sm.walls.bia)}` });
  if (sm.sum.ej > 0.05) out.push({ t: "räknas ej " + f(sm.sum.ej) + " (trapphål o.d.)" });
  if (sm.sum.ute > 0.05) out.push({ t: "ute " + f(sm.sum.ute) + " (balkong o.d.)" });
  out.push({ t: "SS 21054: till ytterväggarnas insida" });
  return out;
}
export const LEGEND_STEP = 360;
export const kindTag = (k) => (k === "bia" ? " · BIA" : k === "ej" ? " · ej" : k === "ute" ? " · ute" : "");

// "10,4 m²" (Swedish decimal comma), or "– m²" for an open region.
export const fmtM2 = (v) => (v == null ? "– m²" : v.toFixed(1).replace(".", ",") + " m²");
