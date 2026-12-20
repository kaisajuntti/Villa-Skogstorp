// Tomtplan: delad ritning (live-sidan #/tomt, PDF i Byggunderlag). Allt i mm, y nedåt.
// Record space:tomt = { bg:{x,y,wmm,opacity,visible,rot}, north:deg, shapes:[…], dims:[…] }
//   shape: { id, g:'poly'|'line'|'pt'|'text', kind, name?, showName?, showArea?, fill?,
//            poly/line: pts:[[x,y]…], line: w?, closed?,
//            pt: x, y, pw?, ph?, rot?, kr? (krondiameter), d? (stam),   text: x, y, text, size? }
//   dim:   { id, a:[x,y], b:[x,y], off?, text? }   (text tom = uppmätt längd)

export const S_PX = 1000 / 19; // mm per pixel på första kartan (skalstock 5 m = 95 px)

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const f = (n) => Math.round(n * 10) / 10;
export const fmtM = (mm) => (Math.round(mm / 100) / 10).toString().replace(".", ",") + " m";
export const fmtM2 = (m2) => (Math.round(m2 * 10) / 10).toString().replace(".", ",") + " m²";

export const INK = "#2b2926";

// ---- typer ----
export const POLY_KINDS = {
  gras: { n: "Gräsmatta", fill: "#d9dfc0", fo: 0.85 },
  skog: { n: "Skog / vildmark", fill: "#a5b794", fo: 0.85 },
  grus: { n: "Grus", fill: "#e9dfc6", fo: 0.9 },
  plattor: { n: "Plattor / sten", fill: "#d9d4ca", fo: 0.9, pat: "plattor" },
  rabatt: { n: "Rabatt / plantering", fill: "#cdb9a0", fo: 0.9, pat: "rabatt" },
  vatten: { n: "Vatten", fill: "#bdd7e2", fo: 0.9 },
  asfalt: { n: "Asfalt / väg", fill: "#c9c9c4", fo: 0.95 },
  gardsplan: { n: "Gårdsplan", fill: "#f8f6ef", fo: 1, stroke: "#d2cbb8", sw: 1 },
  berg: { n: "Berg / block", fill: "#bdbdbd", fo: 1, stroke: "#555", sw: 1.2 },
  hus: { n: "Befintligt hus", fill: "#f3f3f3", fo: 1, stroke: INK, sw: 2, bld: 1 },
  tillbyggnad: { n: "Tillbyggnad", fill: "#ffffff", fo: 1, pat: "hatch", stroke: INK, sw: 2, bld: 1 },
  ny: { n: "Ny byggnad", fill: "#eef6f6", fo: 1, pat: "hatchT", stroke: "#1f4a4a", sw: 2.6, bld: 1 },
  terrass: { n: "Terrass / altan", fill: "#ffffff", fo: 1, stroke: INK, sw: 1.2, bld: 1 },
  egen: { n: "Egen yta", fill: "#dcdcdc", fo: 0.85 },
};
export const LINE_KINDS = {
  gang: { n: "Gång / stig", w: 1200, c: "#e6dcc4", edge: "#b4a88e" },
  stenmur: { n: "Stenmur", w: 900, c: "#b9b9b9", edge: "#555", stones: 1 },
  mur: { n: "Mur / stödmur", w: 400, c: "#8c8a85", edge: INK },
  staket: { n: "Staket", px: 1.6, c: INK, dash: 1 },
  hack: { n: "Häck", w: 900, c: "#6f8f5f", edge: "#4f6f45" },
  kantsten: { n: "Kantsten", px: 3, c: "#777" },
  dike: { n: "Dike / bäck", w: 700, c: "#bdd7e2", edge: "#6aa0b5" },
  ledning: { n: "Ledning", px: 1.6, c: "#3a6f9a", dash: 1 },
  tomtgrans: { n: "Tomt-/arbetsgräns", px: 3.6, c: "#b5203c" },
};
export const PT_KINDS = {
  trad: { n: "Lövträd", shape: "tree", kr: 9000, d: 1000, c: "#2f4a40", crown: "#6f8f5f" },
  barr: { n: "Barrträd", shape: "tree", kr: 5000, d: 700, c: "#243b33", crown: "#4f7a5a" },
  buske: { n: "Buske", shape: "circle", d: 1500, fill: "#7f9f6b", stroke: "#4f6f45" },
  stolpe: { n: "Stolpe / lampa", shape: "circle", d: 300, fill: INK },
  sten: { n: "Sten / block", shape: "ellipse", pw: 2600, ph: 3900, fill: "#d6ccbd", stroke: "#7a5226", sw: 2 },
  bygg_ny: { n: "Ny byggnad (rektangel)", shape: "rect", pw: 8000, ph: 5300, st: "ny" },
  bygg_bef: { n: "Byggnad (rektangel)", shape: "rect", pw: 6000, ph: 4000, st: "hus" },
  terrass_r: { n: "Terrass (rektangel)", shape: "rect", pw: 5000, ph: 4000, st: "terrass" },
  yta_r: { n: "Yta (rektangel)", shape: "rect", pw: 5000, ph: 5000, st: "egen" },
};

// ---- geometri ----
export function polyArea(pts) { // m²
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2 / 1e6;
}
export function lineLen(pts, closed) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]);
  return L;
}
export const ptSize = (s) => {
  const k = PT_KINDS[s.kind] || {};
  if (k.shape === "rect" || k.shape === "ellipse") return [s.pw ?? k.pw, s.ph ?? k.ph];
  const d = s.d ?? k.d ?? 1000; return [d, d];
};
export function ptCorners(s) { // rektangelns hörn (för snap/bbox)
  const [w, h] = ptSize(s), a = ((s.rot || 0) * Math.PI) / 180, c = Math.cos(a), si = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [s.x + x * c - y * si, s.y + x * si + y * c]);
}
export function shapePts(s) {
  if (s.g === "poly" || s.g === "line") return s.pts || [];
  if (s.g === "pt") { const k = PT_KINDS[s.kind] || {}; return k.shape === "rect" || k.shape === "ellipse" ? ptCorners(s) : [[s.x, s.y]]; }
  if (s.g === "text") return [[s.x, s.y]];
  return [];
}
export function shapeBBox(s) {
  let pts = shapePts(s);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (s.g === "pt") { const k = PT_KINDS[s.kind] || {}; const r = (k.shape === "tree" ? (s.kr ?? k.kr) : 0) / 2; if (r) { x0 = Math.min(x0, s.x - r); x1 = Math.max(x1, s.x + r); y0 = Math.min(y0, s.y - r); y1 = Math.max(y1, s.y + r); } }
  return [x0, y0, x1, y1];
}
export function centroid(pts) {
  let x = 0, y = 0; for (const p of pts) { x += p[0]; y += p[1]; } return [x / (pts.length || 1), y / (pts.length || 1)];
}
export function recBounds(rec, withBg = false) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  for (const s of rec.shapes || []) { const b = shapeBBox(s); if (isFinite(b[0])) add(...b); }
  for (const d of rec.dims || []) add(Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1]), Math.max(d.a[0], d.b[0]), Math.max(d.a[1], d.b[1]));
  if (withBg && rec.bg?.wmm && rec.bg.h) add(rec.bg.x, rec.bg.y, rec.bg.x + rec.bg.wmm, rec.bg.y + rec.bg.h);
  return isFinite(x0) ? [x0, y0, x1, y1] : null;
}

// ---- rendering ----
const polyD = (pts, closed) => pts.map((p, i) => (i ? "L" : "M") + f(p[0]) + " " + f(p[1])).join(" ") + (closed ? "Z" : "");

function defs(u) {
  const t = 7 * u;
  return `<defs>
<pattern id="p-hatch" patternUnits="userSpaceOnUse" width="${t}" height="${t}" patternTransform="rotate(45)"><rect width="${t}" height="${t}" fill="#fff"/><line x1="0" y1="0" x2="0" y2="${t}" stroke="${INK}" stroke-width="${1.1 * u}"/></pattern>
<pattern id="p-hatchT" patternUnits="userSpaceOnUse" width="${t}" height="${t}" patternTransform="rotate(55)"><rect width="${t}" height="${t}" fill="#eef6f6"/><line x1="0" y1="0" x2="0" y2="${t}" stroke="#5f8f8f" stroke-width="${0.9 * u}"/></pattern>
<pattern id="p-plattor" patternUnits="userSpaceOnUse" width="${12 * u}" height="${12 * u}"><rect width="${12 * u}" height="${12 * u}" fill="#d9d4ca"/><path d="M0 0H${12 * u}M0 0V${12 * u}" stroke="#aaa49a" stroke-width="${0.8 * u}" fill="none"/></pattern>
<pattern id="p-rabatt" patternUnits="userSpaceOnUse" width="${10 * u}" height="${10 * u}"><rect width="${10 * u}" height="${10 * u}" fill="#cdb9a0"/><circle cx="${3 * u}" cy="${3 * u}" r="${1.1 * u}" fill="#8a7358"/><circle cx="${8 * u}" cy="${7.5 * u}" r="${1.1 * u}" fill="#8a7358"/></pattern>
</defs>`;
}

function renderStyle(st, s) { // fyllning + kant för poly/rect
  const k = POLY_KINDS[st] || POLY_KINDS.egen;
  return { k, fill: s.fill || (k.pat && !s.fill ? `url(#p-${k.pat})` : k.fill), fo: s.fill ? Math.max(k.fo ?? 1, 0.9) : (k.fo ?? 1), stroke: k.stroke, sw: k.sw };
}

function label(x, y, text, u, size = 13, rot = 0, color = INK) {
  if (!text) return "";
  const tr = rot ? ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"` : "";
  return `<text x="${f(x)}" y="${f(y)}" text-anchor="middle" dominant-baseline="central" font-family="Avenir Next,Helvetica,Arial,sans-serif" font-weight="700" font-size="${f(size * u)}" fill="${color}" stroke="#fff" stroke-width="${f(3.2 * u)}" stroke-linejoin="round" paint-order="stroke"${tr}>${esc(text)}</text>`;
}

function shapeSvg(s, u) {
  const id = ` data-id="${esc(s.id)}"`;
  const nm = (x, y, extra = "") => (s.showName && s.name ? label(x, y, s.name, u) : "") + extra;
  if (s.g === "poly") {
    const { k, fill, fo, stroke, sw } = renderStyle(s.kind, s);
    const pts = s.pts || []; if (pts.length < 3) return "";
    const [cx, cy] = centroid(pts);
    const t = (s.showName && s.name ? s.name : "") + (s.showArea ? (s.showName && s.name ? " · " : "") + fmtM2(polyArea(pts)) : "");
    return `<g${id}><path d="${polyD(pts, true)}" fill="${fill}" fill-opacity="${fo}" stroke="${stroke || "none"}" stroke-width="${f((sw || 1) * u)}" stroke-linejoin="round"/>${t ? label(cx, cy, t, u) : ""}</g>`;
  }
  if (s.g === "line") {
    const k = LINE_KINDS[s.kind] || LINE_KINDS.mur, pts = s.pts || []; if (pts.length < 2) return "";
    const w = s.w ?? (k.px ? k.px * u : k.w), d = polyD(pts, s.closed), c = s.fill || k.c;
    const dash = k.dash ? ` stroke-dasharray="${f(6 * u)} ${f(4 * u)}"` : "";
    let out = `<g${id}><path d="${d}" fill="none" stroke="transparent" stroke-width="${f(Math.max(w, 16 * u))}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (k.edge) out += `<path d="${d}" fill="none" stroke="${k.edge}" stroke-width="${f(w + 2.4 * u)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    out += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="${k.dash ? "butt" : "round"}" stroke-linejoin="round"${dash}/>`;
    if (k.stones) out += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="${f(w * 0.62)}" stroke-linecap="round" stroke-dasharray="0 ${f(w * 1.05)}"/>`;
    const [lx, ly] = pts[Math.floor(pts.length / 2)];
    return out + (s.showName && s.name ? label(lx, ly - w / 2 - 8 * u, s.name, u) : "") + "</g>";
  }
  if (s.g === "pt") {
    const k = PT_KINDS[s.kind] || PT_KINDS.stolpe, rot = s.rot || 0, tr = `translate(${f(s.x)} ${f(s.y)}) rotate(${rot})`;
    let body = "";
    if (k.shape === "tree") {
      const kr = (s.kr ?? k.kr) / 2, d = (s.d ?? k.d) / 2;
      body = `<circle r="${f(kr)}" fill="${s.fill || k.crown}" fill-opacity=".28" stroke="${s.fill || k.crown}" stroke-opacity=".7" stroke-width="${f(1 * u)}" stroke-dasharray="${f(5 * u)} ${f(4 * u)}"/><circle r="${f(d)}" fill="${k.c}"/>`;
    } else if (k.shape === "circle") {
      body = `<circle r="${f((s.d ?? k.d) / 2)}" fill="${s.fill || k.fill}"${k.stroke ? ` stroke="${k.stroke}" stroke-width="${f(1.2 * u)}"` : ""}/>`;
    } else if (k.shape === "ellipse") {
      body = `<ellipse rx="${f((s.pw ?? k.pw) / 2)}" ry="${f((s.ph ?? k.ph) / 2)}" fill="${s.fill || k.fill}" stroke="${k.stroke}" stroke-width="${f(k.sw * u)}"/>`;
    } else if (k.shape === "rect") {
      const { fill, fo, stroke, sw } = renderStyle(k.st, s), w = s.pw ?? k.pw, h = s.ph ?? k.ph;
      body = `<rect x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" fill="${fill}" fill-opacity="${fo}" stroke="${stroke || "none"}" stroke-width="${f((sw || 1) * u)}" stroke-linejoin="round"/>`;
    }
    const hit = `<circle r="${f(Math.max(...ptSize(s)) / 2 + 6 * u)}" fill="transparent"/>`;
    const lab = s.showName && s.name ? label(s.x, s.y + (k.shape === "tree" || k.shape === "circle" ? Math.max((s.d ?? k.d ?? 0) / 2, 600) + 11 * u : 0), s.name, u) : "";
    return `<g${id}><g transform="${tr}">${k.shape === "rect" || k.shape === "ellipse" ? "" : hit}${body}</g>${lab}</g>`;
  }
  if (s.g === "text") {
    return `<g${id}>${label(s.x, s.y, s.text || "Text", u, s.size || 15)}<rect x="${f(s.x - 60 * u)}" y="${f(s.y - 10 * u)}" width="${f(120 * u)}" height="${f(20 * u)}" fill="transparent"/></g>`;
  }
  return "";
}

export function dimSvg(d, u) {
  const [x1, y1] = d.a, [x2, y2] = d.b, L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) return "";
  const nx = -(y2 - y1) / L, ny = (x2 - x1) / L, o = d.off || 0;
  const ax = x1 + nx * o, ay = y1 + ny * o, bx = x2 + nx * o, by = y2 + ny * o, tk = 6 * u, col = "#14506e";
  const sg = ny < 0 || (ny === 0 && nx > 0) ? 1 : -1; // etiketten ligger alltid vågrät, på den sida som är "uppåt"
  const mx = (ax + bx) / 2 + nx * sg * 20 * u, my = (ay + by) / 2 + ny * sg * 20 * u;
  const ext = o ? `<path d="M${f(x1)} ${f(y1)}L${f(ax)} ${f(ay)}M${f(x2)} ${f(y2)}L${f(bx)} ${f(by)}" stroke="${col}" stroke-width="${f(0.9 * u)}" opacity=".6"/>` : "";
  return `<g data-id="${esc(d.id)}" data-dim="1"><path d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}" stroke="transparent" stroke-width="${f(16 * u)}"/>${ext}<path d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}M${f(ax - ny * tk)} ${f(ay + nx * tk)}L${f(ax + ny * tk)} ${f(ay - nx * tk)}M${f(bx - ny * tk)} ${f(by + nx * tk)}L${f(bx + ny * tk)} ${f(by - nx * tk)}" stroke="${col}" stroke-width="${f(1.7 * u)}" fill="none"/>${label(mx, my, d.text || fmtM(L), u, 14, 0, col)}</g>`;
}

// vb = [x, y, w, h] (mm). opts.deco = norrpil + skalstock, opts.bg = bakgrundsbild i markupen (live), opts.hide = id att utelämna
export function siteSvg(rec, vb, opts = {}) {
  const u = vb[2] / 1000; // 1 "pixel" i en 1000 px bred bild
  let inner = defs(u);
  if (opts.bg && opts.bgImg && rec.bg && rec.bg.visible !== false) {
    const b = rec.bg, w = b.wmm, h = b.wmm * (opts.bgImg.h / opts.bgImg.w);
    inner += `<image href="${opts.bgImg.dataUrl}" x="${f(b.x)}" y="${f(b.y)}" width="${f(w)}" height="${f(h)}" opacity="${b.opacity ?? 0.6}" preserveAspectRatio="none"${b.rot ? ` transform="rotate(${b.rot} ${f(b.x + w / 2)} ${f(b.y + h / 2)})"` : ""} pointer-events="none"/>`;
  }
  for (const s of rec.shapes || []) inner += shapeSvg(s, u);
  for (const d of rec.dims || []) inner += dimSvg(d, u);
  if (opts.deco !== false) inner += decoSvg(rec, vb, u);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(vb[0])} ${f(vb[1])} ${f(vb[2])} ${f(vb[3])}" width="100%" height="auto" style="display:block;touch-action:none;user-select:none">${inner}${opts.extra || ""}</svg>`;
}

function decoSvg(rec, vb, u) {
  // skalstock längst ner till vänster, norrpil uppe till höger
  const nice = [1, 2, 5, 10, 20, 50, 100, 200], target = vb[2] * 0.22 / 1000;
  const L = nice.filter((n) => n <= target).pop() || 1, mm = L * 1000;
  const x = vb[0] + 24 * u, y = vb[1] + vb[3] - 26 * u, hh = 5 * u;
  let sc = `<g pointer-events="none" font-family="Avenir Next,Helvetica,Arial,sans-serif" font-size="${12 * u}" fill="${INK}"><rect x="${f(x - 8 * u)}" y="${f(y - 22 * u)}" width="${f(mm + 34 * u)}" height="${f(42 * u)}" fill="#fff" opacity=".8"/>`;
  sc += `<rect x="${f(x)}" y="${f(y)}" width="${f(mm / 2)}" height="${f(hh)}" fill="${INK}"/><rect x="${f(x + mm / 2)}" y="${f(y)}" width="${f(mm / 2)}" height="${f(hh)}" fill="#fff" stroke="${INK}" stroke-width="${f(u)}"/><rect x="${f(x)}" y="${f(y)}" width="${f(mm)}" height="${f(hh)}" fill="none" stroke="${INK}" stroke-width="${f(u)}"/>`;
  sc += `<text x="${f(x)}" y="${f(y - 6 * u)}">0</text><text x="${f(x + mm)}" y="${f(y - 6 * u)}" text-anchor="middle">${L} m</text></g>`;
  const nx = vb[0] + vb[2] - 40 * u, ny = vb[1] + 46 * u;
  const na = `<g pointer-events="none" transform="translate(${f(nx)} ${f(ny)}) rotate(${rec.north ?? 0}) scale(${f(u)})"><path d="M0 -26L8 10L0 4L-8 10Z" fill="${INK}"/><text y="-32" text-anchor="middle" font-family="Avenir Next,Helvetica,Arial,sans-serif" font-weight="700" font-size="14" fill="${INK}">N</text></g>`;
  return sc + na;
}

// Utsnitt som passar innehållet (för PDF-blad)
export function fitView(rec, aspect = 1, pad = 4000, withBg = false) {
  const b = recBounds(rec, withBg) || [0, 0, 60000, 40000];
  let w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  if (aspect) { if (w / h < aspect) w = h * aspect; else h = w / aspect; }
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  return [cx - w / 2, cy - h / 2, w, h];
}
