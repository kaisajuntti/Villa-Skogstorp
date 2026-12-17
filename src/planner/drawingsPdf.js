// Byggunderlag-PDF: ett A4-blad per våningsritning (ren plan med mått), valfritt försättsblad,
// fri text med kommentarer/frågor per blad. Inställningar = space:drawings (pages/Drawings.jsx).
import { loadPlanForPrint } from "../state.js";
import { buildPlanSvg } from "./planSvg.js";
import { newDoc, safe, svgToJpeg, loadImg } from "./pdf.js";

export const SHEET_DEFAULTS = { bg: false, dims: true, wallw: true, areas: true, items: true, stairs: true };
const M = 10, INK = [51, 49, 46];

const isStair = (it) => it.stair || /^trappa/.test(it.id || "");

// Rasterise one sheet's plan. Returns { data, ratio, vbw } (vbw = drawing width in mm of the building).
async function sheetImage(sheet, px = 2600) {
  const { plan, bgImg } = await loadPlanForPrint(sheet.plan);
  if (!plan?.room) return null;
  const o = { ...SHEET_DEFAULTS, ...(sheet.opts || {}) };
  const items = (plan.items || []).filter((it) => (isStair(it) ? o.stairs : o.items));
  const svg = buildPlanSvg({ ...plan, items, comments: [], dims: o.dims ? plan.dims || [] : [], areas: o.areas ? plan.areas || [] : [],
    embedBg: !!(o.bg && bgImg && plan.bg), bgImg: o.bg ? bgImg : null, bgT: o.bg ? plan.bg || null : null, wallw: !!o.wallw });
  const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/);
  const r = await svgToJpeg(svg, px, o.bg ? bgImg : null, o.bg ? plan.bg : null);
  return { data: r.dataUrl, ratio: r.ratio, vbw: vb ? parseFloat(vb[3]) : 0 };
}

export async function buildDrawingsPdf({ rec, ids = null, onProgress }) {
  const cover = rec.cover || {};
  const sheets = (rec.sheets || []).filter((s) => s.on !== false && (!ids || ids.includes(s.id)));
  const withCover = cover.on === true && !ids;
  const doc = newDoc({ orientation: "p" });
  let first = true;
  const page = (orient) => { if (first) { first = false; if (orient === "l") { doc.deletePage(1); doc.addPage("a4", "l"); } } else doc.addPage("a4", orient); };
  const text = (t, x, y, w, size = 10, lh = 4.6) => {
    doc.setFontSize(size); const lines = doc.splitTextToSize(String(t || ""), w); doc.text(lines, x, y); return lines.length * lh;
  };
  const date = new Date().toLocaleDateString("sv-SE");

  if (withCover) {
    page("p");
    doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(22);
    doc.text(cover.title || "Villa Skogstorp – byggunderlag", M, 30);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text([cover.rev ? "Revision " + cover.rev : "", cover.date || date].filter(Boolean).join("  ·  "), M, 38);
    let y = 52;
    if (cover.text) { doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("Allmänna kommentarer", M, y); y += 6; doc.setFont("helvetica", "normal"); y += text(cover.text, M, y, 190) + 6; }
    const qs = [...(rec.questions || []).map((q) => ({ ...q, where: "Allmänt" })),
      ...(cover.collect ? sheets.flatMap((s) => (s.questions || []).map((q) => ({ ...q, where: s.title }))) : [])].filter((q) => q.text?.trim() && q.status !== "Besvarad");
    if (qs.length) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("Frågor", M, y); y += 6; doc.setFont("helvetica", "normal");
      qs.forEach((q, i) => {
        const h = text(`${i + 1}. ${q.where ? "[" + q.where + "] " : ""}${q.text}`, M, y, 190);
        y += h + 2; if (y > 280) { doc.addPage("a4", "p"); y = 20; }
      });
    }
  }

  let n = 0;
  for (const s of sheets) {
    n++; onProgress?.(s.title || "Blad " + n);
    const img = await sheetImage(s);
    // auto: the orientation in which the drawing comes out larger (leaving ~35 mm for header + text)
    const fit = (pw, ph) => { if (!img) return 0; const aw = pw - 2 * M, ah = ph - 35 - 2 * M; return Math.min(aw, ah / img.ratio); };
    const scn = parseFloat(s.scale);
    const fitsAt = (pw, ph) => img?.vbw && scn > 0 && img.vbw / scn <= pw - 2 * M && (img.vbw / scn) * img.ratio <= ph - 2 * M - 16;
    let land = s.orient === "l" || (s.orient !== "p" && img && fit(297, 210) > fit(210, 297));
    if (!s.orient || s.orient === "auto") { if (fitsAt(210, 297)) land = false; else if (fitsAt(297, 210)) land = true; }
    page(land ? "l" : "p");
    const PW = land ? 297 : 210, PH = land ? 210 : 297;
    doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
    doc.text(s.title || "Ritning", M, M + 4);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    const bits = ["Villa Skogstorp", cover.rev ? "rev " + cover.rev : "", date];
    doc.text(bits.filter(Boolean).join("  ·  "), PW - M, M + 4, { align: "right" });
    doc.setDrawColor(180); doc.line(M, M + 6.5, PW - M, M + 6.5);
    // comments + questions under the drawing
    const qs = (s.questions || []).filter((q) => q.text?.trim());
    const blocks = [];
    if (s.comments?.trim()) blocks.push(["Kommentarer", s.comments.trim()]);
    if (qs.length) blocks.push(["Frågor", qs.map((q, i) => `${i + 1}. ${q.text}${q.status === "Besvarad" ? " (besvarad)" : ""}`).join("\n")]);
    doc.setFontSize(9);
    const W = PW - 2 * M;
    const mk = blocks.map(([h, t]) => ({ h, lines: doc.splitTextToSize(t, W) }));
    const textH = mk.reduce((a, b) => a + 7.5 + b.lines.length * 4, 0);
    const top = M + 10, bottom = PH - M - 6 - (textH ? textH + 3 : 0);
    if (img) {
      const availW = PW - 2 * M, availH = bottom - top;
      let w = availW, h = w * img.ratio; if (h > availH) { h = availH; w = h / img.ratio; }
      const x = M + (availW - w) / 2;
      doc.addImage(img.data, "JPEG", x, top, w, h);
      if (img.vbw && !(parseFloat(s.scale) > 0)) { doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`Skala ca 1:${Math.round(img.vbw / w)} (A4)`, PW - M, bottom + 3, { align: "right" }); doc.setTextColor(...INK); }
    }
    // fixed scale: the sheet above is the overview; the drawing in true scale follows (tiled over A4 pages when it does not fit)
    const sc = parseFloat(s.scale);
    let tiles = null, textOnNext = false;
    if (sc > 0 && img?.vbw) {
      const Wm = img.vbw / sc, Hm = Wm * img.ratio;
      const bottomFull = PH - M - 6;
      if (Wm <= PW - 2 * M && Hm <= bottomFull - top) {
        if (Hm > bottom - top) textOnNext = true; // no room for the text under the drawing → it gets its own page
        doc.setFillColor(255, 255, 255); doc.rect(M, top, PW - 2 * M, bottom - top, "F");
        const x = M + (PW - 2 * M - Wm) / 2;
        doc.addImage(img.data, "JPEG", x, top, Wm, Hm);
        doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`Skala 1:${sc} (A4) – skriv ut i 100 %`, PW - M, (textOnNext ? top + Hm : bottom) + 3, { align: "right" }); doc.setTextColor(...INK);
      } else tiles = { Wm, Hm };
    }
    let y = bottom + 8;
    if (textOnNext && mk.length) { doc.addPage("a4", land ? "l" : "p"); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text((s.title || "Ritning") + " – kommentarer och frågor", M, M + 4); y = M + 14; }
    for (const b of mk) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(b.h, M, y); y += 4.5;
      doc.setFont("helvetica", "normal"); doc.text(b.lines, M, y); y += b.lines.length * 4 + 3;
    }
    if (tiles) {
      const hi = await sheetImage(s, Math.min(4200, Math.round(tiles.Wm / 25.4 * 200)));
      const im = await loadImg(hi.data);
      const land2 = tiles.Wm > tiles.Hm;
      const TW = (land2 ? 297 : 210) - 2 * M, TH = (land2 ? 210 : 297) - 2 * M - 8, OV = 10;
      const nx = Math.max(1, Math.ceil((tiles.Wm - OV) / (TW - OV))), ny = Math.max(1, Math.ceil((tiles.Hm - OV) / (TH - OV)));
      const pxmm = im.naturalWidth / tiles.Wm;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x0 = i * (TW - OV), y0 = j * (TH - OV), w = Math.min(TW, tiles.Wm - x0), h = Math.min(TH, tiles.Hm - y0);
        const c = document.createElement("canvas"); c.width = Math.round(w * pxmm); c.height = Math.round(h * pxmm);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(im, Math.round(x0 * pxmm), Math.round(y0 * pxmm), c.width, c.height, 0, 0, c.width, c.height);
        doc.addPage("a4", land2 ? "l" : "p");
        doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.text(`${s.title || "Ritning"} – del ${j * nx + i + 1}/${nx * ny}  (rad ${j + 1}, kolumn ${i + 1})`, M, M + 3);
        doc.setFont("helvetica", "normal"); doc.setFontSize(8);
        doc.text(`Skala 1:${sc} – skriv ut i 100 %. Överlapp ${OV} mm.`, (land2 ? 297 : 210) - M, M + 3, { align: "right" });
        doc.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", M, M + 8, w, h);
        doc.setDrawColor(200); doc.rect(M, M + 8, w, h);
      }
    }
  }
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i); const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`${i} / ${total}`, w - M, h - 5, { align: "right" });
  }
  doc.save((safe(rec.filename || "byggunderlag") + (ids ? "_" + safe(sheets[0]?.title || "blad") : "")) + ".pdf");
}
