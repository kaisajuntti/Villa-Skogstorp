// The whole inventory as a landscape A4 list: what, description, price and room to write by hand.
import { newDoc } from "./pdf.js";
import { fmtKr, priceSum } from "./inventory.js";

const M = 14, W = 297, H = 210;
const INK = [51, 49, 46], BLUE = [90, 122, 140], MUTED = [122, 117, 110], LINE = [190, 184, 174];
const COLS = [["Inventarie", 52], ["Beskrivning / länk", 92], ["Pris", 25], ["Egna noteringar", W - 2 * M - 169]];

// groups: [{ title, rows: [{ name, desc, url, price, w, h }] }]
export function saveInventoryPdf(groups) {
  const doc = newDoc({ orientation: "l" });
  let y = 0;
  const font = (size, style = "normal", color = INK) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); };
  const page = (first) => {
    if (!first) doc.addPage("a4", "l");
    doc.setFillColor(...BLUE); doc.rect(0, 0, W, 4, "F");
    font(9.5, "bold", BLUE); doc.text("VILLA SKOGSTORP · INVENTARIELISTA", M, 12);
    font(8, "normal", MUTED); doc.text(new Date().toLocaleDateString("sv-SE"), W - M, 12, { align: "right" });
    y = 20;
    font(7.5, "bold", MUTED);
    let x = M;
    for (const [label, w] of COLS) { doc.text(label.toUpperCase(), x + 1.5, y); x += w; }
    y += 2;
    doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
  };
  page(true);
  for (const g of groups) {
    if (!g.rows.length) continue;
    if (y + 28 > H - M) page();
    y += 7; font(10.5, "bold", BLUE); doc.text(g.title, M, y); y += 2.5;
    for (const r of g.rows) {
      font(8.5);
      const name = doc.splitTextToSize(r.name || "(namnlöst)", COLS[0][1] - 3);
      const desc = doc.splitTextToSize([r.desc, r.url].filter(Boolean).join("\n"), COLS[1][1] - 3);
      const h = Math.min(H - M - 28, Math.max(18, desc.length * 3.7 + 5, name.length * 3.7 + 9));
      if (y + h > H - M) page();
      font(8.5, "bold"); doc.text(name, M + 1.5, y + 4.5);
      if (r.w) { font(7.5, "normal", MUTED); doc.text(`${r.w}×${r.h} mm`, M + 1.5, y + 4.5 + name.length * 3.7); }
      font(8.5); doc.text(desc.slice(0, Math.floor((h - 3) / 3.7)), M + COLS[0][1] + 1.5, y + 4.5);
      doc.text(fmtKr(r.price), M + COLS[0][1] + COLS[1][1] + COLS[2][1] - 2, y + 4.5, { align: "right" });
      y += h;
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
      let x = M;
      for (const [, w] of COLS.slice(0, -1)) { x += w; doc.line(x, y - h, x, y); }
    }
  }
  const sum = priceSum(groups.flatMap((g) => g.rows));
  if (sum) { if (y + 10 > H - M) page(); font(11, "bold"); doc.text("Summa: " + fmtKr(sum), M + 169 - 2, y + 7, { align: "right" }); }
  doc.save("Villa_Skogstorp_inventarielista.pdf");
}
