// Fönsterförteckning: typer enligt beställningen (karmyttermått B × H, mm) och sammanställning per plan.
// Varje fönster i planen kan ha `fk` ("F1" …). Trippelfönstret F5 ritas som 3 öppningar à 500 och
// räknas som 1 fönster (`FTYPES.F5.parts` = 3).
export const FTYPES = {
  F1: { luft: "4-luft", B: 1150, H: 1750, parts: 1, note: "" },
  F2: { luft: "2-luft", B: 1150, H: 600, parts: 1, note: "låg" },
  F3: { luft: "1-luft", B: 874, H: 1760, parts: 1, note: "trapphuset" },
  F4: { luft: "2-luft", B: 600, H: 1735, parts: 1, note: "smalt, högt" },
  F5: { luft: "3-luft", B: 1500, H: 950, parts: 3, note: "trippelfönster (3 × 500)" },
  F6: { luft: "1-luft", B: 500, H: 650, parts: 1, note: "" },
  F7: { luft: "Halvmåne", B: 1589, H: 965, parts: 1, note: "källaren" },
};
export const FCODES = Object.keys(FTYPES);
// bredd per öppning (en del av ett flerdelat fönster)
export const partWidth = (code) => { const t = FTYPES[code]; return t ? Math.round(t.B / t.parts) : null; };

// Sammanställning: floors = [{ title, plan }]. Returnerar { rows:[{code,type,per:[n…],total}], untagged:[n per plan] }.
export function windowSchedule(floors) {
  const rows = FCODES.map((code) => ({ code, type: FTYPES[code], per: floors.map(() => 0), total: 0 }));
  const untagged = floors.map(() => 0);
  floors.forEach((f, i) => {
    for (const o of f.plan?.openings || []) {
      if (o.kind !== "fonster") continue;
      const r = rows.find((x) => x.code === o.fk);
      if (r) r.per[i] += 1 / r.type.parts; else untagged[i] += 1;
    }
  });
  rows.forEach((r) => { r.per = r.per.map((v) => Math.round(v * 100) / 100); r.total = Math.round(r.per.reduce((a, b) => a + b, 0) * 100) / 100; });
  return { rows, untagged };
}
export const fmtN = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));
