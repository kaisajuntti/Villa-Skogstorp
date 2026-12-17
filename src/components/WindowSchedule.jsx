// Fönsterförteckning (live ur planerna): typ, karmmått, antal per plan. Visas på Våningar.
import { useFloorPlans } from "./InstSection.jsx";
import { windowSchedule, fmtN } from "../planner/windows.js";

const th = { textAlign: "left", fontWeight: 600, fontSize: 12, color: "var(--muted)", padding: "4px 8px", borderBottom: "1px solid var(--line)" };
const td = { fontSize: 13, padding: "4px 8px", borderBottom: "1px solid var(--line)" };

export default function WindowSchedule() {
  const floors = useFloorPlans();
  if (!floors.length || floors.some((f) => !f.plan)) return null;
  const { rows, untagged } = windowSchedule(floors);
  const tot = rows.reduce((s, r) => s + r.total, 0);
  const un = untagged.reduce((a, b) => a + b, 0);
  return (
    <div style={{ marginTop: 22 }}>
      <h3>Fönsterförteckning – nya fönster i tillbyggnaden</h3>
      <p className="sub" style={{ marginTop: 0 }}>Karmyttermått B × H (mm) enligt beställningen. Antal räknas live ur planerna (fönster med F-kod).</p>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", background: "#fff", border: "1px solid var(--line)" }}>
          <thead><tr><th style={th}>Typ</th><th style={th}>Fönster</th><th style={th}>B × H</th>
            {floors.map((f) => <th key={f.id} style={{ ...th, textAlign: "right" }}>{f.title}</th>)}<th style={{ ...th, textAlign: "right" }}>Totalt</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}><td style={{ ...td, fontWeight: 700 }}>{r.code}</td><td style={td}>{r.type.luft}{r.type.note ? ` · ${r.type.note}` : ""}</td>
                <td style={{ ...td, fontFamily: "ui-monospace,monospace" }}>{r.type.B} × {r.type.H}</td>
                {r.per.map((v, i) => <td key={i} style={{ ...td, textAlign: "right" }}>{v ? fmtN(v) : "–"}</td>)}
                <td style={{ ...td, textAlign: "right", fontWeight: 600 }}>{fmtN(r.total)}</td></tr>))}
            <tr><td style={{ ...td, fontWeight: 700 }} colSpan={3}>Summa</td>
              {floors.map((f, i) => <td key={f.id} style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fmtN(rows.reduce((s, r) => s + r.per[i], 0))}</td>)}
              <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fmtN(tot)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="sub">Beställt: 22 fönster (trippelfönstret F5 räknas som 1).{un ? ` Fönster utan F-kod (befintligt hus m.m.): ${un} st.` : ""}</p>
    </div>
  );
}
