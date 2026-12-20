// Tomtplanerare (#/tomt): karta som bakgrund (kalibrerad i riktiga mått) + ytor, linjer, objekt och mått ovanpå.
// Record space:tomt (se planner/siteSvg.js), kartan i vs:v1:bg:tomt. Sparas bara efter en riktig ändring på den här enheten.
import { useCallback, useEffect, useRef, useState } from "react";
import { storage, spaceKey, bgKey } from "../storage.js";
import { canEdit } from "../config.js";
import { ask } from "../ask.jsx";
import VersionHistory from "../components/VersionHistory.jsx";
import {
  POLY_KINDS, LINE_KINDS, PT_KINDS, S_PX, siteSvg, recBounds, shapePts, shapeBBox, polyArea, lineLen, fmtM, fmtM2, ptSize, INK,
} from "../planner/siteSvg.js";

const uid = () => "s" + Math.random().toString(36).slice(2, 9);
const num = (v) => { const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, "")); return Number.isFinite(n) ? n : null; };
const KIND_SETS = { poly: POLY_KINDS, line: LINE_KINDS, pt: PT_KINDS };
const TOOLS = [["valj", "↖ Välj"], ["yta", "▱ Yta"], ["linje", "〰 Linje"], ["placera", "● Objekt"], ["mat", "↔ Mått"], ["text", "T Text"], ["karta", "🗺 Flytta karta"], ["kal", "📏 Kalibrera"]];
const swatch = (k) => k.fill || k.c || k.crown || "#ccc";

function downscaleImage(file, maxDim = 2000, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * sc), h = Math.round(img.height * sc);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve({ dataUrl: c.toDataURL("image/jpeg", quality), w, h });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

const move = (s, dx, dy) => {
  if (s.g === "poly" || s.g === "line") return { ...s, pts: s.pts.map(([x, y]) => [x + dx, y + dy]) };
  if (s.g === "pt" || s.g === "text") return { ...s, x: s.x + dx, y: s.y + dy };
  return s;
};

function NF({ label, val, on, w = 78, ed, lab, fld }) {
  const [t, setT] = useState(String(val ?? ""));
  useEffect(() => { setT(String(val ?? "")); }, [val]);
  return <label style={lab}>{label}<input style={{ ...fld, width: w }} inputMode="decimal" value={t} disabled={!ed} onChange={(e) => { setT(e.target.value); const n = num(e.target.value); if (n != null) on(n); }} /></label>;
}

export default function Site() {
  const ed = canEdit();
  const [rec, setRec] = useState(null);
  const [bgImg, setBgImg] = useState(null);
  const [view, setView] = useState(null); // { cx, cy, w } (mm)
  const [size, setSize] = useState({ w: 800, h: 600, ok: false });
  const [tool, setTool] = useState("valj");
  const [kinds, setKinds] = useState({ yta: "gras", linje: "gang", placera: "trad" });
  const [sel, setSel] = useState(null); // { id, vi? }
  const [draft, setDraft] = useState(null); // { tool, pts }
  const [snapOn, setSnapOn] = useState(true);
  const [status, setStatus] = useState("");
  const [showBg, setShowBg] = useState(true);
  const recRef = useRef(null), box = useRef(null), hist = useRef([]), dirty = useRef(false), saveT = useRef(null), lastPush = useRef(0);
  const ptrs = useRef(new Map()), gest = useRef(null), viewRef = useRef(null), toolRef = useRef("valj");
  recRef.current = rec; viewRef.current = view; toolRef.current = tool;

  // ---------- load / save ----------
  const load = useCallback(async () => {
    try {
      const r = await storage.get(spaceKey("tomt"));
      setRec(r ? { shapes: [], dims: [], north: 0, ...JSON.parse(r.value) } : { shapes: [], dims: [], north: 0 });
      const b = await storage.get(bgKey("tomt"));
      setBgImg(b ? JSON.parse(b.value) : null);
    } catch { setRec({ shapes: [], dims: [], north: 0 }); }
  }, []);
  useEffect(() => {
    load();
    const onSync = () => { if (!dirty.current) load(); };
    window.addEventListener("vs-sync", onSync);
    return () => window.removeEventListener("vs-sync", onSync);
  }, [load]);
  const save = (next) => {
    dirty.current = true; clearTimeout(saveT.current);
    saveT.current = setTimeout(async () => {
      try { await storage.set(spaceKey("tomt"), JSON.stringify(next)); setStatus("Sparat"); } catch { setStatus("Kunde inte spara"); }
      dirty.current = false;
    }, 600);
  };
  const edit = (fn, histMode = true) => {
    if (!ed) return;
    const prev = recRef.current, next = fn(prev);
    if (histMode && (histMode !== "co" || Date.now() - lastPush.current > 1500)) { hist.current.push(prev); if (hist.current.length > 80) hist.current.shift(); lastPush.current = Date.now(); }
    recRef.current = next; setRec(next); save(next);
  };
  const undo = () => { const p = hist.current.pop(); if (!p) return; recRef.current = p; setRec(p); save(p); setSel(null); };

  // ---------- view ----------
  useEffect(() => {
    const el = box.current; if (!el) return;
    const upd = () => { if (el.clientWidth > 50 && el.clientHeight > 50) setSize({ w: el.clientWidth, h: el.clientHeight, ok: true }); };
    const ro = new ResizeObserver(upd);
    ro.observe(el); upd();
    return () => ro.disconnect();
  }, [rec === null]);
  const fit = useCallback(() => {
    const r = recRef.current; if (!r) return;
    let b = recBounds(r);
    const bg = r.bg;
    if (bg && bgImg) { const bb = [bg.x, bg.y, bg.x + bg.wmm, bg.y + bg.wmm * (bgImg.h / bgImg.w)]; b = b ? [Math.min(b[0], bb[0]), Math.min(b[1], bb[1]), Math.max(b[2], bb[2]), Math.max(b[3], bb[3])] : bb; }
    if (!b) b = [0, 0, 60000, 40000];
    const asp = size.h / size.w, bw = b[2] - b[0], bh = b[3] - b[1];
    setView({ cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, w: Math.max(bw * 1.04, (bh * 1.04) / asp) });
  }, [bgImg, size.w, size.h]);
  useEffect(() => { if (rec && !view && size.ok) fit(); }, [rec, bgImg, size.w, size.h]); // eslint-disable-line
  const vb = view ? [view.cx - view.w / 2, view.cy - ((view.w * size.h) / size.w) / 2, view.w, (view.w * size.h) / size.w] : null;
  const k = view ? view.w / size.w : 1; // mm per px

  const toWorld = (cx, cy) => {
    const r = box.current.getBoundingClientRect(), v = viewRef.current, kk = v.w / r.width;
    return [v.cx + (cx - r.left - r.width / 2) * kk, v.cy + (cy - r.top - r.height / 2) * kk];
  };
  const zoomAt = (cx, cy, factor) => {
    const v = viewRef.current; if (!v) return;
    const r = box.current.getBoundingClientRect(), a = toWorld(cx, cy), nw = Math.min(400000, Math.max(800, v.w * factor)), kk = nw / r.width;
    setView({ w: nw, cx: a[0] - (cx - r.left - r.width / 2) * kk, cy: a[1] - (cy - r.top - r.height / 2) * kk });
  };
  useEffect(() => {
    const el = box.current; if (!el) return;
    const wh = (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); };
    el.addEventListener("wheel", wh, { passive: false });
    return () => el.removeEventListener("wheel", wh);
  }, [rec === null]); // eslint-disable-line

  // ---------- snapping ----------
  const snap = (p, exclude) => {
    if (!snapOn) return p;
    const tol = 11 * k; let best = null, bd = tol;
    for (const s of recRef.current.shapes) { if (s.id === exclude) continue; for (const q of shapePts(s)) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } } }
    if (best) return [best[0], best[1]];
    return [Math.round(p[0] / 100) * 100, Math.round(p[1] / 100) * 100];
  };

  // ---------- creating ----------
  const addShape = (s) => { edit((r) => ({ ...r, shapes: [...r.shapes, s] })); setSel({ id: s.id }); };
  const finishDraft = (d = draft) => {
    if (!d) return;
    if (d.tool === "yta" && d.pts.length >= 3) { addShape({ id: uid(), g: "poly", kind: kinds.yta, name: POLY_KINDS[kinds.yta].n, pts: d.pts }); setTool("valj"); }
    else if (d.tool === "linje" && d.pts.length >= 2) { addShape({ id: uid(), g: "line", kind: kinds.linje, name: LINE_KINDS[kinds.linje].n, pts: d.pts }); setTool("valj"); }
    setDraft(null);
  };
  const onTap = async (p0) => {
    const t = toolRef.current;
    if (!ed) return;
    if (t === "yta" || t === "linje") {
      const p = snap(p0), d = draft && draft.tool === t ? draft : { tool: t, pts: [] };
      if (t === "yta" && d.pts.length >= 3 && Math.hypot(p[0] - d.pts[0][0], p[1] - d.pts[0][1]) < 14 * k) return finishDraft(d);
      if (t === "linje" && d.pts.length >= 2 && Math.hypot(p[0] - d.pts.at(-1)[0], p[1] - d.pts.at(-1)[1]) < 14 * k) return finishDraft(d);
      setDraft({ tool: t, pts: [...d.pts, p] });
    } else if (t === "placera") {
      const p = snap(p0), kd = kinds.placera;
      addShape({ id: uid(), g: "pt", kind: kd, name: PT_KINDS[kd].n, x: p[0], y: p[1] }); setTool("valj");
    } else if (t === "mat") {
      const p = snap(p0), d = draft && draft.tool === "mat" ? draft : { tool: "mat", pts: [] };
      if (!d.pts.length) setDraft({ tool: "mat", pts: [p] });
      else { const id = uid(); edit((r) => ({ ...r, dims: [...r.dims, { id, a: d.pts[0], b: p, off: 0 }] })); setDraft(null); setSel({ id }); setTool("valj"); }
    } else if (t === "text") {
      const txt = await ask("Text:", ""); if (txt) { addShape({ id: uid(), g: "text", kind: "text", x: p0[0], y: p0[1], text: txt, size: 15 }); setTool("valj"); }
    } else if (t === "kal") {
      const d = draft && draft.tool === "kal" ? draft : { tool: "kal", pts: [] };
      if (!d.pts.length) { setDraft({ tool: "kal", pts: [p0] }); return; }
      const A = d.pts[0], dist = Math.hypot(p0[0] - A[0], p0[1] - A[1]);
      setDraft(null);
      const ans = await ask("Verkligt avstånd mellan punkterna (meter)?", fmtM(dist).replace(" m", ""));
      const m = num(ans); if (!m || dist < 10) return;
      const fct = (m * 1000) / dist;
      edit((r) => { const b = r.bg; if (!b) return r; return { ...r, bg: { ...b, wmm: b.wmm * fct, x: A[0] - (A[0] - b.x) * fct, y: A[1] - (A[1] - b.y) * fct } }; });
      setStatus("Kartan skalad (×" + fct.toFixed(3).replace(".", ",") + "). Ritade objekt ligger kvar.");
    }
  };

  // ---------- pointer ----------
  const hitOf = (e) => {
    const el = e.target.closest?.("[data-h],[data-id]");
    if (!el) return null;
    return el.dataset.h ? { h: el.dataset.h } : { id: el.dataset.id };
  };
  const onDown = (e) => {
    if (!view) return;
    box.current.setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      gest.current = { type: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, w0: viewRef.current.w, anchor: toWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
      return;
    }
    const hit = hitOf(e), w0 = toWorld(e.clientX, e.clientY);
    const g = { type: "tap", sx: e.clientX, sy: e.clientY, w0, moved: false, start: recRef.current, view0: { ...viewRef.current }, hit };
    const t = toolRef.current;
    if (t === "valj" && ed) {
      if (hit?.h) {
        let h = hit.h;
        const sh = recRef.current.shapes.find((s) => s.id === sel?.id);
        if (h.startsWith("m:") && sh) { // lägg in punkt vid mittpunkten och dra den
          const i = +h.slice(2), pts = sh.pts, a = pts[i], b = pts[(i + 1) % pts.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const np = [...pts.slice(0, i + 1), mid, ...pts.slice(i + 1)];
          edit((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sh.id ? { ...s, pts: np } : s)) }));
          g.start = recRef.current; h = "v:" + (i + 1); setSel({ id: sh.id, vi: i + 1 });
        } else if (h.startsWith("v:")) setSel({ id: sel.id, vi: +h.slice(2) });
        g.type = "handle"; g.h = h; g.sid = sel?.id; g.hist = true;
      } else if (hit?.id) {
        setSel({ id: hit.id }); g.type = "body"; g.sid = hit.id;
      } else g.type = "pan";
    } else if (t === "karta" && ed) g.type = "bgmove";
    else g.type = "pan";
    gest.current = g;
  };
  const onMove = (e) => {
    const p = ptrs.current.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    const g = gest.current; if (!g) return;
    if (g.type === "pinch" && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const r = box.current.getBoundingClientRect(), nw = Math.min(400000, Math.max(800, g.w0 * (g.d0 / d))), kk = nw / r.width, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      setView({ w: nw, cx: g.anchor[0] - (mx - r.left - r.width / 2) * kk, cy: g.anchor[1] - (my - r.top - r.height / 2) * kk });
      return;
    }
    const dxp = e.clientX - g.sx, dyp = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dxp, dyp) > 6) g.moved = true;
    if (!g.moved) return;
    const v0 = g.view0, kk = v0.w / size.w;
    if (g.type === "pan" || g.type === "tap") { setView({ ...v0, cx: v0.cx - dxp * kk, cy: v0.cy - dyp * kk }); return; }
    const w = [g.w0[0] + dxp * kk, g.w0[1] + dyp * kk], dx = w[0] - g.w0[0], dy = w[1] - g.w0[1];
    const apply = (fn) => { const next = fn(g.start); recRef.current = next; setRec(next); g.changed = true; };
    if (g.type === "bgmove") apply((r) => ({ ...r, bg: { ...r.bg, x: r.bg.x + dx, y: r.bg.y + dy } }));
    else if (g.type === "body") {
      if (g.start.dims.some((d) => d.id === g.sid)) apply((r) => ({ ...r, dims: r.dims.map((d) => (d.id === g.sid ? { ...d, a: [d.a[0] + dx, d.a[1] + dy], b: [d.b[0] + dx, d.b[1] + dy] } : d)) }));
      else { const q = (x) => Math.round(x / 50) * 50; apply((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === g.sid ? move(s, q(dx), q(dy)) : s)) })); }
    } else if (g.type === "handle") {
      const h = g.h, sid = g.sid;
      const dim = g.start.dims.find((d) => d.id === sid);
      if (dim) {
        if (h === "a" || h === "b") { const p2 = snap(w, null); apply((r) => ({ ...r, dims: r.dims.map((d) => (d.id === sid ? { ...d, [h]: p2 } : d)) })); }
        else if (h === "o") { const L = Math.hypot(dim.b[0] - dim.a[0], dim.b[1] - dim.a[1]) || 1, nx = -(dim.b[1] - dim.a[1]) / L, ny = (dim.b[0] - dim.a[0]) / L; apply((r) => ({ ...r, dims: r.dims.map((d) => (d.id === sid ? { ...d, off: Math.round((w[0] - dim.a[0]) * nx + (w[1] - dim.a[1]) * ny) } : d)) })); }
        return;
      }
      const sh = g.start.shapes.find((s) => s.id === sid); if (!sh) return;
      if (h.startsWith("v:")) { const i = +h.slice(2), p2 = snap(w, sid); apply((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sid ? { ...s, pts: s.pts.map((q, j) => (j === i ? p2 : q)) } : s)) })); }
      else if (sh.g === "pt") {
        const a = ((sh.rot || 0) * Math.PI) / 180, lx = (w[0] - sh.x) * Math.cos(a) + (w[1] - sh.y) * Math.sin(a), ly = -(w[0] - sh.x) * Math.sin(a) + (w[1] - sh.y) * Math.cos(a);
        if (h === "rot") { let deg = (Math.atan2(w[1] - sh.y, w[0] - sh.x) * 180) / Math.PI + 90; deg = Math.round(deg); if (Math.abs(((deg + 45) % 90) - 45) < 3) deg = Math.round(deg / 90) * 90; apply((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sid ? { ...s, rot: ((deg % 360) + 360) % 360 } : s)) })); }
        else if (h === "sz") apply((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sid ? { ...s, pw: Math.max(200, Math.round((2 * Math.abs(lx)) / 50) * 50), ph: Math.max(200, Math.round((2 * Math.abs(ly)) / 50) * 50) } : s)) }));
        else if (h === "kr") apply((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sid ? { ...s, kr: Math.max(500, Math.round((2 * Math.hypot(w[0] - sh.x, w[1] - sh.y)) / 100) * 100) } : s)) }));
      }
    }
  };
  const onUp = (e) => {
    ptrs.current.delete(e.pointerId);
    const g = gest.current;
    if (!g) return;
    if (g.type === "pinch") { if (ptrs.current.size < 2) gest.current = null; return; }
    gest.current = null;
    if (g.changed) { hist.current.push(g.start); if (hist.current.length > 80) hist.current.shift(); save(recRef.current); return; }
    if (!g.moved) {
      if (g.type === "tap" || g.type === "pan") { if (toolRef.current === "valj") setSel(null); else onTap(g.w0); }
      else if (g.type === "body" || g.type === "handle") { /* markerad redan */ }
      else if (g.type === "bgmove") { /* ingen flytt */ }
    }
  };

  // ---------- keyboard ----------
  useEffect(() => {
    const kd = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === "Escape") { setDraft(null); setSel(null); setTool("valj"); }
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); del(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "z") { e.preventDefault(); undo(); }
      else if (e.key === "Enter" && draft) finishDraft();
    };
    window.addEventListener("keydown", kd); return () => window.removeEventListener("keydown", kd);
  }); // eslint-disable-line

  if (!rec) return <div className="page"><p className="sub">Laddar …</p></div>;
  const shape = rec.shapes.find((s) => s.id === sel?.id), dim = rec.dims.find((d) => d.id === sel?.id);
  const setS = (patch, mode = "co") => edit((r) => ({ ...r, shapes: r.shapes.map((s) => (s.id === sel.id ? { ...s, ...patch } : s)) }), mode);
  const setD = (patch, mode = "co") => edit((r) => ({ ...r, dims: r.dims.map((d) => (d.id === sel.id ? { ...d, ...patch } : d)) }), mode);
  const del = () => {
    if (!sel) return;
    if (sel.vi != null && shape && shape.pts && shape.pts.length > (shape.g === "poly" ? 3 : 2)) { setS({ pts: shape.pts.filter((_, i) => i !== sel.vi) }, true); setSel({ id: sel.id }); return; }
    edit((r) => ({ ...r, shapes: r.shapes.filter((s) => s.id !== sel.id), dims: r.dims.filter((d) => d.id !== sel.id) })); setSel(null);
  };
  const dup = () => { if (!shape) return; const c = move({ ...shape, id: uid() }, 1500, 1500); addShape(c); };
  const order = (dir) => edit((r) => { const a = [...r.shapes], i = a.findIndex((s) => s.id === sel.id), j = dir === "top" ? a.length - 1 : 0; const [s] = a.splice(i, 1); a.splice(j, 0, s); return { ...r, shapes: a }; });

  // ---------- overlay (handles, markering, utkast) ----------
  const u = vb ? vb[2] / 1000 : 1;
  const fx = (n) => Math.round(n * 10) / 10;
  let extra = "";
  const dot = (x, y, h, hollow, col = "#14506e") => `<circle data-h="${h}" cx="${fx(x)}" cy="${fx(y)}" r="${fx((hollow ? 5 : 8) * u)}" fill="${hollow ? "#fff" : "#fff"}" stroke="${col}" stroke-width="${fx(2.2 * u)}" ${hollow ? 'opacity=".75"' : ""}/>`;
  if (ed && tool === "valj" && shape) {
    const pts = shapePts(shape), accent = "#2a7fff";
    if (shape.g === "poly" || shape.g === "line") {
      const closed = shape.g === "poly" || shape.closed;
      extra += `<path d="${pts.map((p, i) => (i ? "L" : "M") + fx(p[0]) + " " + fx(p[1])).join("")}${closed ? "Z" : ""}" fill="none" stroke="${accent}" stroke-width="${fx(2 * u)}" stroke-dasharray="${fx(6 * u)} ${fx(4 * u)}" pointer-events="none"/>`;
      const n = pts.length, mids = closed ? n : n - 1;
      for (let i = 0; i < mids; i++) { const a = pts[i], b = pts[(i + 1) % n]; extra += dot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, "m:" + i, true); }
      pts.forEach((p, i) => { extra += dot(p[0], p[1], "v:" + i, false, sel.vi === i ? "#d4341c" : "#14506e"); });
    } else if (shape.g === "pt") {
      const kd = PT_KINDS[shape.kind] || {}, [w, h] = ptSize(shape), a = ((shape.rot || 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
      if (kd.shape === "rect" || kd.shape === "ellipse") {
        const cs = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [shape.x + x * c - y * sn, shape.y + x * sn + y * c]);
        extra += `<path d="M${cs.map((p) => fx(p[0]) + " " + fx(p[1])).join("L")}Z" fill="none" stroke="${accent}" stroke-width="${fx(2 * u)}" stroke-dasharray="${fx(6 * u)} ${fx(4 * u)}" pointer-events="none"/>`;
        const rh = h / 2 + 26 * u; extra += dot(shape.x + (0 * c - -rh * sn), shape.y + (0 * sn + -rh * c), "rot", false, "#d4341c") + dot(cs[2][0], cs[2][1], "sz", false);
      } else {
        extra += `<circle cx="${fx(shape.x)}" cy="${fx(shape.y)}" r="${fx(Math.max(w / 2, 6 * u) + 4 * u)}" fill="none" stroke="${accent}" stroke-width="${fx(2 * u)}" stroke-dasharray="${fx(6 * u)} ${fx(4 * u)}" pointer-events="none"/>`;
        if (kd.shape === "tree") extra += dot(shape.x + (shape.kr ?? kd.kr) / 2, shape.y, "kr", false, "#2f7a4a");
      }
    } else if (shape.g === "text") {
      extra += `<rect x="${fx(shape.x - 62 * u)}" y="${fx(shape.y - 12 * u)}" width="${fx(124 * u)}" height="${fx(24 * u)}" fill="none" stroke="${accent}" stroke-width="${fx(1.5 * u)}" stroke-dasharray="${fx(5 * u)} ${fx(4 * u)}" pointer-events="none"/>`;
    }
  }
  if (ed && tool === "valj" && dim) {
    const L = Math.hypot(dim.b[0] - dim.a[0], dim.b[1] - dim.a[1]) || 1, nx = -(dim.b[1] - dim.a[1]) / L, ny = (dim.b[0] - dim.a[0]) / L, o = dim.off || 0;
    extra += dot(dim.a[0], dim.a[1], "a", false) + dot(dim.b[0], dim.b[1], "b", false) + dot((dim.a[0] + dim.b[0]) / 2 + nx * o, (dim.a[1] + dim.b[1]) / 2 + ny * o, "o", true, "#d4341c");
  }
  if (draft?.pts?.length) {
    const col = draft.tool === "kal" ? "#d4341c" : "#2a7fff";
    extra += `<path d="${draft.pts.map((p, i) => (i ? "L" : "M") + fx(p[0]) + " " + fx(p[1])).join("")}" fill="none" stroke="${col}" stroke-width="${fx(2 * u)}" stroke-dasharray="${fx(6 * u)} ${fx(4 * u)}" pointer-events="none"/>`;
    draft.pts.forEach((p) => { extra += `<circle cx="${fx(p[0])}" cy="${fx(p[1])}" r="${fx(5 * u)}" fill="${col}" pointer-events="none"/>`; });
  }
  const svgStr = vb ? siteSvg(rec, vb, { extra }) : "";
  const bgEl = vb && showBg && rec.bg && rec.bg.visible !== false && bgImg ? (
    <svg viewBox={vb.join(" ")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
      <image href={bgImg.dataUrl} x={rec.bg.x} y={rec.bg.y} width={rec.bg.wmm} height={rec.bg.wmm * (bgImg.h / bgImg.w)} opacity={rec.bg.opacity ?? 0.6} preserveAspectRatio="none"
        transform={rec.bg.rot ? `rotate(${rec.bg.rot} ${rec.bg.x + rec.bg.wmm / 2} ${rec.bg.y + (rec.bg.wmm * (bgImg.h / bgImg.w)) / 2})` : undefined} />
    </svg>
  ) : null;

  const kindSet = (t) => (t === "yta" ? POLY_KINDS : t === "linje" ? LINE_KINDS : PT_KINDS);
  const fld = { fontSize: 13, padding: "5px 7px", border: "1px solid var(--ink)", borderRadius: 6, fontFamily: "inherit", width: 78 };
  const lab = { fontSize: 12, color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: 4 };
  const numF = (label, val, on, w = 78) => <NF key={(sel?.id || "") + label} label={label} val={val} on={on} w={w} ed={ed} lab={lab} fld={fld} />;
  const onBg = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setStatus("Läser in karta …");
    try {
      const img = await downscaleImage(file, 2000, 0.8);
      await storage.set(bgKey("tomt"), JSON.stringify(img)); setBgImg(img);
      edit((r) => ({ ...r, bg: r.bg ? { ...r.bg } : { x: 0, y: 0, wmm: img.w * S_PX, opacity: 0.6, visible: true, rot: 0 } }));
      setStatus("Karta inläst – kalibrera skalan med 📏 Kalibrera"); setTimeout(fit, 50);
    } catch { setStatus("Kunde inte läsa bilden"); }
    e.target.value = "";
  };
  const makePdf = async () => {
    setStatus("Skapar PDF …");
    try {
      const { buildDrawingsPdf } = await import("../planner/drawingsPdf.js");
      await buildDrawingsPdf({ rec: { filename: "tomtplan", sheets: [{ id: "t", kind: "site", title: "Tomtplan", on: true, orient: "auto", opts: { bg: false, dims: true }, comments: "", questions: [] }] } });
      setStatus("PDF klar");
    } catch (er) { setStatus("Fel: " + er.message); }
  };
  const kindSelect = (s, g) => (
    <select disabled={!ed} value={s.kind} onChange={(e) => setS({ kind: e.target.value }, true)} style={{ ...fld, width: "auto" }}>
      {Object.entries(KIND_SETS[g]).map(([id, kd]) => <option key={id} value={id}>{kd.n}</option>)}
    </select>
  );
  const pk = shape?.g === "pt" ? PT_KINDS[shape.kind] || {} : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="pl-bar" style={{ display: "flex", gap: 6, padding: "8px 10px", alignItems: "center", flexWrap: "wrap", borderBottom: "1px solid var(--line)", background: "#fff" }}>
        {TOOLS.filter(([t]) => ed || t === "valj").map(([t, l]) => (
          <button key={t} className={"btn small" + (tool === t ? " primary" : "")} onClick={() => { setTool(t); setDraft(null); if (t !== "valj") setSel(null); }}>{l}</button>
        ))}
        <span style={{ width: 8 }} />
        <button className="btn small" onClick={undo} disabled={!hist.current.length}>↶ Ångra</button>
        <button className="btn small" onClick={fit}>⤢ Passa</button>
        <label style={lab}><input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} /> Fäst</label>
        <button className="btn small" onClick={makePdf}>⬇ PDF</button>
        <span className="pl-hint sub" style={{ marginLeft: "auto" }}>{status}</span>
      </div>

      {ed && ["yta", "linje", "placera"].includes(tool) && (
        <div className="pl-bar" style={{ display: "flex", gap: 6, padding: "6px 10px", flexWrap: "wrap", alignItems: "center", background: "#fbf9f4", borderBottom: "1px solid var(--line)" }}>
          {Object.entries(kindSet(tool)).map(([id, kd]) => (
            <button key={id} className={"btn small" + (kinds[tool] === id ? " primary" : "")} onClick={() => setKinds({ ...kinds, [tool]: id })}>
              <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: swatch(kd), border: "1px solid #0003", marginRight: 5 }} />{kd.n}
            </button>
          ))}
          {draft?.pts?.length > 0 && <><button className="btn small primary" onClick={() => finishDraft()}>✓ Klar</button><button className="btn small" onClick={() => setDraft({ ...draft, pts: draft.pts.slice(0, -1) })}>↶ Punkt</button><button className="btn small" onClick={() => setDraft(null)}>Avbryt</button></>}
          <span className="pl-hint sub">{tool === "placera" ? "Tryck på kartan för att placera." : "Tryck för varje hörn · tryck på första punkten (yta) eller sista (linje) för att avsluta."}</span>
        </div>
      )}
      {ed && (tool === "mat" || tool === "kal") && <div className="pl-bar" style={{ padding: "6px 10px", background: "#fbf9f4", borderBottom: "1px solid var(--line)" }}><span className="sub" style={{ fontSize: 13 }}>{tool === "mat" ? "Tryck på två punkter för att mäta (sparas som mått)." : "Tryck på två punkter på kartan vars verkliga avstånd du känner (t.ex. skalstocken) och skriv in avståndet."}</span></div>}
      {ed && tool === "karta" && <div className="pl-bar" style={{ padding: "6px 10px", background: "#fbf9f4", borderBottom: "1px solid var(--line)" }}><span className="sub" style={{ fontSize: 13 }}>Dra för att flytta bakgrundskartan (ritade objekt ligger kvar).</span></div>}

      {(shape || dim) && (
        <div className="pl-bar" style={{ display: "flex", gap: 8, padding: "7px 10px", flexWrap: "wrap", alignItems: "center", background: "#f3f6f8", borderBottom: "1px solid var(--line)" }}>
          {shape && <>
            {shape.g !== "text" && <input style={{ ...fld, width: 130 }} placeholder="Namn" value={shape.name || ""} disabled={!ed} onChange={(e) => setS({ name: e.target.value })} />}
            {shape.g !== "text" && <label style={lab}><input type="checkbox" disabled={!ed} checked={!!shape.showName} onChange={(e) => setS({ showName: e.target.checked }, true)} /> Visa namn</label>}
            {shape.g !== "text" && kindSelect(shape, shape.g)}
            {shape.g !== "text" && <label style={lab}>Färg<input type="color" disabled={!ed} value={shape.fill || "#cccccc"} onChange={(e) => setS({ fill: e.target.value })} style={{ width: 30, height: 24, padding: 0, border: "1px solid var(--ink)", borderRadius: 4 }} />{shape.fill && <button className="btn small" onClick={() => setS({ fill: undefined }, true)}>Std</button>}</label>}
            {shape.g === "poly" && <><span className="sub" style={{ fontSize: 13 }}>{fmtM2(polyArea(shape.pts))}</span><label style={lab}><input type="checkbox" disabled={!ed} checked={!!shape.showArea} onChange={(e) => setS({ showArea: e.target.checked }, true)} /> Visa m²</label></>}
            {shape.g === "line" && <>{numF("Bredd mm", shape.w, (n) => setS({ w: n }))}<button className="btn small" onClick={() => setS({ w: undefined }, true)}>Std</button><label style={lab}><input type="checkbox" disabled={!ed} checked={!!shape.closed} onChange={(e) => setS({ closed: e.target.checked }, true)} /> Sluten</label><span className="sub" style={{ fontSize: 13 }}>{fmtM(lineLen(shape.pts, shape.closed))}</span></>}
            {shape.g === "pt" && <>
              {numF("X", Math.round(shape.x), (n) => setS({ x: n }))}{numF("Y", Math.round(shape.y), (n) => setS({ y: n }))}
              {(pk.shape === "rect" || pk.shape === "ellipse") && <>{numF("B mm", ptSize(shape)[0], (n) => setS({ pw: n }))}{numF("D mm", ptSize(shape)[1], (n) => setS({ ph: n }))}</>}
              {pk.shape === "tree" && <>{numF("Krona mm", shape.kr ?? pk.kr, (n) => setS({ kr: n }))}{numF("Stam mm", shape.d ?? pk.d, (n) => setS({ d: n }))}</>}
              {pk.shape === "circle" && numF("Ø mm", shape.d ?? pk.d, (n) => setS({ d: n }))}
              {(pk.shape === "rect" || pk.shape === "ellipse") && <>{numF("Vinkel °", Math.round(shape.rot || 0), (n) => setS({ rot: ((n % 360) + 360) % 360 }), 62)}<button className="btn small" onClick={() => setS({ rot: ((shape.rot || 0) + 15) % 360 }, true)}>↻ 15°</button><button className="btn small" onClick={() => setS({ rot: ((shape.rot || 0) + 345) % 360 }, true)}>↺ 15°</button></>}
            </>}
            {shape.g === "text" && <><input style={{ ...fld, width: 180 }} value={shape.text || ""} disabled={!ed} onChange={(e) => setS({ text: e.target.value })} />{numF("Storlek", shape.size || 15, (n) => setS({ size: n }), 56)}</>}
            {ed && <><button className="btn small" onClick={dup}>⧉ Kopiera</button><button className="btn small" onClick={() => order("top")}>⇡ Fram</button><button className="btn small" onClick={() => order("bottom")}>⇣ Bak</button></>}
            {ed && <button className="btn small danger" onClick={del}>{sel.vi != null && shape.pts ? "Ta bort punkt" : "🗑 Ta bort"}</button>}
          </>}
          {dim && <>
            <span className="sub" style={{ fontSize: 13 }}>Mått {fmtM(Math.hypot(dim.b[0] - dim.a[0], dim.b[1] - dim.a[1]))}</span>
            <input style={{ ...fld, width: 110 }} placeholder="Egen text" value={dim.text || ""} disabled={!ed} onChange={(e) => setD({ text: e.target.value })} />
            {ed && <button className="btn small danger" onClick={del}>🗑 Ta bort</button>}
          </>}
        </div>
      )}

      <div ref={box} style={{ position: "relative", flex: 1, minHeight: 0, background: "#fff", overflow: "hidden", touchAction: "none", cursor: tool === "valj" ? "default" : "crosshair" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {bgEl}
        <div style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: svgStr.replace('width="100%" height="auto"', 'width="100%" height="100%"') }} />
        <div style={{ position: "absolute", right: 10, bottom: 10, display: "flex", flexDirection: "column", gap: 6 }} onPointerDown={(e) => e.stopPropagation()}>
          <button className="btn small" onClick={() => zoomAt(size.w / 2 + box.current.getBoundingClientRect().left, size.h / 2 + box.current.getBoundingClientRect().top, 0.7)}>＋</button>
          <button className="btn small" onClick={() => zoomAt(size.w / 2 + box.current.getBoundingClientRect().left, size.h / 2 + box.current.getBoundingClientRect().top, 1.4)}>－</button>
        </div>
      </div>

      <details style={{ padding: "6px 10px", borderTop: "1px solid var(--line)", background: "#fff", maxHeight: "38vh", overflow: "auto" }}>
        <summary style={{ cursor: "pointer", fontSize: 13 }}>Karta, norr & historik</summary>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
          {ed && <label className="btn small" style={{ cursor: "pointer" }}>🗺 {bgImg ? "Byt karta" : "Ladda upp karta"}<input type="file" accept="image/*" hidden onChange={onBg} /></label>}
          {bgImg && rec.bg && <>
            <label style={lab}>Styrka<input type="range" min="0.1" max="1" step="0.05" value={rec.bg.opacity ?? 0.6} disabled={!ed} onChange={(e) => edit((r) => ({ ...r, bg: { ...r.bg, opacity: +e.target.value } }), "co")} /></label>
            <label style={lab}><input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} /> Visa karta (den här enheten)</label>
            {ed && <button className="btn small danger" onClick={async () => { if (confirm("Ta bort kartan?")) { await storage.delete(bgKey("tomt")); setBgImg(null); edit((r) => ({ ...r, bg: null })); } }}>Ta bort karta</button>}
          </>}
          {numF("Norr (° från uppåt, + medurs)", rec.north ?? 0, (n) => edit((r) => ({ ...r, north: n }), "co"), 64)}
        </div>
        <VersionHistory storageKey={spaceKey("tomt")} onRestored={load} />
      </details>
    </div>
  );
}
