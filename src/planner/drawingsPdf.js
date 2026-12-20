// Byggunderlag-PDF: ett A4-blad per våningsritning (ren plan med mått), valfritt försättsblad,
// fri text med kommentarer/frågor per blad. Inställningar = space:drawings (pages/Drawings.jsx).
import { loadPlanForPrint } from "../state.js";
import { buildPlanSvg } from "./planSvg.js";
import { areaGrid, areaSummary, areaLegend } from "./geom.js";
import { normSection, sectionSvg } from "./stairSection.js";
import { siteSvg, fitView } from "./siteSvg.js";
import { newDoc, safe, svgToJpeg, loadImg } from "./pdf.js";

export const SHEET_DEFAULTS = { bg: false, dims: true, wallw: true, areas: true, items: true, stairs: true };
const M = 10, INK = [51, 49, 46];

const isStair = (it) => it.stair || /^trappa/.test(it.id || "");

// Rasterise one sheet's plan. Returns { data, ratio, vbw } (vbw = drawing width in mm of the building).
async function sheetImage(sheet, px = 2600, legendOn = true) {
  if (sheet.kind === "site") { // tomtplanen (space:tomt) – passa-till-sida, "Skala ca 1:xx" beräknas av bladet
    const { space, bgImg } = await loadPlanForPrint("tomt");
    const o = { bg: false, dims: true, ...(sheet.opts || {}) };
    const r0 = { shapes: [], dims: [], north: 0, ...space }, r1 = { ...r0, dims: o.dims ? r0.dims : [] };
    const vb = fitView(r1, null, 3500);
    const r = await svgToJpeg(siteSvg(r1, vb), px + 600, o.bg && bgImg ? bgImg : null, o.bg ? r0.bg : null);
    return { data: r.dataUrl, ratio: r.ratio, vbw: vb[2], legend: [] };
  }
  if (sheet.kind === "stairs") { // trappsektionen (space:stairs) – alltid passa-till-sida
    const { space } = await loadPlanForPrint("stairs");
    const svg = sectionSvg(normSection(space?.sec || {}), space?.mirror !== false, { date: new Date().toLocaleDateString("sv-SE") });
    const r = await svgToJpeg(svg, 5000);
    return { data: r.dataUrl, ratio: r.ratio, vbw: 0, legend: [] };
  }
  const { plan, bgImg } = await loadPlanForPrint(sheet.plan);
  if (!plan?.room) return null;
  const o = { ...SHEET_DEFAULTS, ...(sheet.opts || {}) };
  const items = (plan.items || []).filter((it) => (isStair(it) ? o.stairs : o.items));
  const svg = buildPlanSvg({ ...plan, items, comments: [], dims: o.dims ? plan.dims || [] : [], areas: o.areas ? plan.areas || [] : [],
    embedBg: !!(o.bg && bgImg && plan.bg), bgImg: o.bg ? bgImg : null, bgT: o.bg ? plan.bg || null : null, wallw: !!o.wallw, legendOn });
  const areas = o.areas ? plan.areas || [] : [];
  const legend = areas.length ? areaLegend(areaSummary(areaGrid(plan.room, plan.walls || []), areas)).map((l) => l.t) : [];
  const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/);
  const r = await svgToJpeg(svg, px, o.bg ? bgImg : null, o.bg ? plan.bg : null);
  return { data: r.dataUrl, ratio: r.ratio, vbw: vb ? parseFloat(vb[3]) : 0, legend };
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
    const scn = !s.kind && parseFloat(s.scale) > 0 ? parseFloat(s.scale) : 0;
    const img = await sheetImage(s, 2600, !scn); // fixed scale: the m² box is drawn as text beside/below instead
    const qs = (s.questions || []).filter((q) => q.text?.trim());
    const blocks = [];
    if (scn && img?.legend?.length) blocks.push(["Ytor", img.legend.join("\n")]);
    if (s.comments?.trim()) blocks.push(["Kommentarer", s.comments.trim()]);
    if (qs.length) blocks.push(["Frågor", qs.map((q, i) => `${i + 1}. ${q.text}${q.status === "Besvarad" ? " (besvarad)" : ""}`).join("\n")]);
    const measure = (w, size = 9) => { doc.setFontSize(size); return blocks.map(([h, t]) => ({ h, lines: doc.splitTextToSize(t, w) })); };
    const heightOf = (mk, lh = 4) => mk.reduce((a2, b2) => a2 + 7.5 + b2.lines.length * lh, 0);
    const drawBlocks = (mk, x, y, size = 9, lh = 4) => {
      for (const b2 of mk) {
        doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(size); doc.text(b2.h, x, y); y += 4.5;
        doc.setFont("helvetica", "normal"); doc.text(b2.lines, x, y); y += b2.lines.length * lh + 3;
      }
      return y;
    };
    const header = (PW, compact) => {
      doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
      doc.text(s.title || "Ritning", M, compact ? 8 : M + 4);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8);
      doc.text(["Villa Skogstorp", cover.rev ? "rev " + cover.rev : "", date].filter(Boolean).join("  ·  "), PW - M, compact ? 8 : M + 4, { align: "right" });
      doc.setDrawColor(180); doc.line(M, compact ? 9.5 : M + 6.5, PW - M, compact ? 9.5 : M + 6.5);
    };
    const orientPref = (fitsFn, fallbackLand) => {
      if (s.orient === "l") return true; if (s.orient === "p") return false;
      if (fitsFn?.(210, 297)) return false; if (fitsFn?.(297, 210)) return true; return fallbackLand;
    };
    const fitLand = img ? (() => { const f = (pw, ph) => Math.min(pw - 2 * M, (ph - 35 - 2 * M) / img.ratio); return f(297, 210) > f(210, 297); })() : false;

    // ---- true scale that fits one A4: drawing top-left, m² + comments + questions in the free column / below ----
    const Wm = scn && img?.vbw ? img.vbw / scn : 0, Hm = Wm * (img?.ratio || 0);
    const fits1 = (pw, ph) => Wm > 0 && Wm <= pw - 2 * M && Hm <= ph - 11 - 8;
    if (scn && fits1(210, 297) || scn && fits1(297, 210)) {
      const land = orientPref(fits1, false);
      if (fits1(land ? 297 : 210, land ? 210 : 297)) {
        page(land ? "l" : "p");
        const PW = land ? 297 : 210, PH = land ? 210 : 297;
        header(PW, true);
        doc.addImage(img.data, "JPEG", M, 11, Wm, Hm);
        doc.setFontSize(7.5); doc.setTextColor(120);
        doc.text(`Skala 1:${scn} (A4) – skriv ut i 100 %`, M, PH - 4.5); doc.setTextColor(...INK);
        const colW = PW - M - (M + Wm) - 4;
        let done = false;
        if (land && colW >= 42) {
          const mk = measure(colW, 8);
          if (heightOf(mk, 3.5) <= PH - 11 - 10) { drawBlocks(mk, M + Wm + 4, 16, 8, 3.5); done = true; }
        }
        if (!done) {
          const mk = measure(PW - 2 * M);
          const free = PH - 8 - (11 + Hm);
          if (heightOf(mk) <= free - 4) drawBlocks(mk, M, 11 + Hm + 6);
          else if (mk.length) { doc.addPage("a4", land ? "l" : "p"); header(PW, false); drawBlocks(mk, M, M + 14); }
        }
        continue;
      }
    }

    // ---- fit-to-page (also the overview before tiled true-scale pages) ----
    const imgFit = scn && img ? await sheetImage(s, 2600, true) : img;
    const land = orientPref(null, fitLand);
    page(land ? "l" : "p");
    const PW = land ? 297 : 210, PH = land ? 210 : 297;
    header(PW, false);
    const mk = measure(PW - 2 * M).filter((b2) => !(scn && b2.h === "Ytor"));
    const textH = heightOf(mk);
    const top = M + 10, bottom = PH - M - 6 - (textH ? textH + 3 : 0);
    if (imgFit) {
      const availW = PW - 2 * M, availH = bottom - top;
      let w = availW, h = w * imgFit.ratio; if (h > availH) { h = availH; w = h / imgFit.ratio; }
      doc.addImage(imgFit.data, "JPEG", M + (availW - w) / 2, top, w, h);
      if (imgFit.vbw) { doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`Skala ca 1:${Math.round(imgFit.vbw / w)} (A4)`, PW - M, bottom + 3, { align: "right" }); doc.setTextColor(...INK); }
    }
    drawBlocks(mk, M, bottom + 8);

    if (scn && img?.vbw) {
      const hi = await sheetImage(s, Math.min(4200, Math.round(Wm / 25.4 * 200)), true);
      const im = await loadImg(hi.data);
      const WmT = hi.vbw / scn, HmT = WmT * hi.ratio;
      const land2 = WmT > HmT;
      const TW = (land2 ? 297 : 210) - 2 * M, TH = (land2 ? 210 : 297) - 2 * M - 8, OV = 10;
      const nx = Math.max(1, Math.ceil((WmT - OV) / (TW - OV))), ny = Math.max(1, Math.ceil((HmT - OV) / (TH - OV)));
      const pxmm = im.naturalWidth / WmT;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x0 = i * (TW - OV), y0 = j * (TH - OV), w = Math.min(TW, WmT - x0), h = Math.min(TH, HmT - y0);
        const c = document.createElement("canvas"); c.width = Math.round(w * pxmm); c.height = Math.round(h * pxmm);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(im, Math.round(x0 * pxmm), Math.round(y0 * pxmm), c.width, c.height, 0, 0, c.width, c.height);
        doc.addPage("a4", land2 ? "l" : "p");
        doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.text(`${s.title || "Ritning"} – del ${j * nx + i + 1}/${nx * ny}  (rad ${j + 1}, kolumn ${i + 1})`, M, M + 3);
        doc.setFont("helvetica", "normal"); doc.setFontSize(8);
        doc.text(`Skala 1:${scn} – skriv ut i 100 %. Överlapp ${OV} mm.`, (land2 ? 297 : 210) - M, M + 3, { align: "right" });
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
