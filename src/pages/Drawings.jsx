// Byggunderlag: välj vilka våningsritningar som ska skrivas ut (A4, ren plan med mått) + fri text per blad.
import { useEffect, useRef, useState } from "react";
import { useSpace } from "../state.js";
import { canEdit } from "../config.js";
import { useFloorPlans } from "../components/InstSection.jsx";
import { SHEET_DEFAULTS } from "../planner/drawingsPdf.js";

const OPTS = [["bg", "Bakgrundsbild (arkitektens ritning / karta)"], ["dims", "Mått"], ["wallw", "Väggbredd (mm)"], ["areas", "Rum med m² + BOA/BIA"], ["items", "Objekt / inredning"], ["stairs", "Trappor"]];
const SCALES = ["", "200", "150", "100", "75", "50"];
const uid = () => Math.random().toString(36).slice(2, 9);
const ta = { width: "100%", boxSizing: "border-box", fontSize: 14, padding: 8, border: "1.5px solid var(--ink)", borderRadius: 8, fontFamily: "inherit" };

export default function Drawings() {
  const [rec, update] = useSpace("drawings");
  const floors = useFloorPlans();
  const [busy, setBusy] = useState(null);
  const [status, setStatus] = useState("");
  const ed = canEdit();
  const seeded = useRef(false);
  // first visit: one sheet per floor plan
  useEffect(() => {
    if (rec && !rec.sheets && floors.length && ed && !seeded.current) {
      seeded.current = true;
      update({ sheets: floors.map((f) => ({ id: uid(), title: f.title, plan: f.planId, on: true, opts: { ...SHEET_DEFAULTS }, comments: "", questions: [] })) });
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rec) return <div className="page"><p className="sub">Laddar …</p></div>;
  const sheets = rec.sheets || [];
  const setSheet = (id, patch) => update({ sheets: sheets.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const setOpt = (s, k, v) => setSheet(s.id, { opts: { ...SHEET_DEFAULTS, ...(s.opts || {}), [k]: v } });
  const move = (i, d) => { const a = [...sheets]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; update({ sheets: a }); };
  const cover = rec.cover || {};
  const setCover = (p) => update({ cover: { ...cover, ...p } });
  const make = async (ids) => {
    setBusy(ids ? ids[0] : "all"); setStatus("Skapar PDF …");
    try {
      const { buildDrawingsPdf } = await import("../planner/drawingsPdf.js");
      await buildDrawingsPdf({ rec, ids, onProgress: (t) => setStatus("Skapar PDF … " + t) });
      setStatus("PDF klar – " + new Date().toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }));
    } catch (e) { setStatus("Fel: " + e.message); }
    setBusy(null);
  };
  const planName = (id) => floors.find((f) => f.planId === id)?.title || id;

  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <h1>BYGGUNDERLAG</h1>
      <p className="sub">Ritningar för byggarna: ett A4-blad per våning – ren plan med mått, utan inventarielista. Välj vad som ritas, skriv kommentarer och frågor per blad.</p>
      <div className="row" style={{ margin: "10px 0 16px", alignItems: "center", gap: 10 }}>
        <button className="btn primary" disabled={!!busy} onClick={() => make(null)}>⬇ Skapa PDF</button>
        <input value={rec.filename || ""} placeholder="Filnamn (byggunderlag)" disabled={!ed} onChange={(e) => update({ filename: e.target.value })} style={{ ...ta, width: 220, padding: 6 }} />
        <span className="sub">{status}</span>
      </div>

      <div className="card" style={{ padding: 14, marginBottom: 14, border: "1px solid var(--line)", borderRadius: 10, background: "#fff" }}>
        <label style={{ fontWeight: 600 }}><input type="checkbox" disabled={!ed} checked={cover.on === true} onChange={(e) => setCover({ on: e.target.checked })} /> Försättsblad (allmänna kommentarer och frågor)</label>
        {cover.on === true && (
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <input style={ta} placeholder="Rubrik" value={cover.title || ""} disabled={!ed} onChange={(e) => setCover({ title: e.target.value })} />
              <input style={{ ...ta, width: 120 }} placeholder="Revision" value={cover.rev || ""} disabled={!ed} onChange={(e) => setCover({ rev: e.target.value })} />
            </div>
            <textarea style={ta} rows={4} placeholder="Allmänna kommentarer …" value={cover.text || ""} disabled={!ed} onChange={(e) => setCover({ text: e.target.value })} />
            <Questions list={rec.questions || []} ed={ed} onChange={(q) => update({ questions: q })} title="Allmänna frågor" />
            <label style={{ fontSize: 13 }}><input type="checkbox" disabled={!ed} checked={cover.collect === true} onChange={(e) => setCover({ collect: e.target.checked })} /> Ta med öppna frågor från alla blad på försättsbladet</label>
          </div>
        )}
      </div>

      {sheets.map((s, i) => (
        <div key={s.id} style={{ padding: 14, marginBottom: 12, border: "1px solid var(--line)", borderRadius: 10, background: "#fff", opacity: s.on === false ? 0.55 : 1 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input type="checkbox" title="Med i PDF:en" disabled={!ed} checked={s.on !== false} onChange={(e) => setSheet(s.id, { on: e.target.checked })} />
            <input style={{ ...ta, flex: 1, minWidth: 160, fontWeight: 600 }} value={s.title || ""} disabled={!ed} onChange={(e) => setSheet(s.id, { title: e.target.value })} />
            {s.kind === "stairs" ? <span className="sub">Trappsektion (från Trappor)</span> : s.kind === "site" ? <span className="sub">Tomtplan (från Tomt)</span> :
            <select disabled={!ed} value={s.plan} onChange={(e) => setSheet(s.id, { plan: e.target.value })} style={{ ...ta, width: "auto", padding: 6 }}>
              {floors.map((f) => <option key={f.planId} value={f.planId}>{f.title}</option>)}
            </select>}
            <select disabled={!ed} value={s.orient || "auto"} onChange={(e) => setSheet(s.id, { orient: e.target.value })} style={{ ...ta, width: "auto", padding: 6 }}>
              <option value="auto">Papper: auto</option><option value="l">Liggande</option><option value="p">Stående</option>
            </select>
            {!s.kind && <select disabled={!ed} value={SCALES.includes(String(s.scale)) ? String(s.scale) : s.scale ? "own" : ""} onChange={(e) => setSheet(s.id, { scale: e.target.value === "own" ? "100" : e.target.value })} style={{ ...ta, width: "auto", padding: 6 }} title="Skala. Ryms inte ritningen på ett A4 följer den i äkta skala delad på flera sidor.">
              <option value="">Skala: passa till sida</option>
              {SCALES.filter(Boolean).map((v) => <option key={v} value={v}>1:{v}</option>)}
              <option value="own">Egen skala …</option>
            </select>}
            {!s.kind && s.scale && !SCALES.includes(String(s.scale)) && (
              <span style={{ fontSize: 13 }}>1:<input type="number" min="10" max="1000" step="1" disabled={!ed} value={s.scale} onChange={(e) => setSheet(s.id, { scale: e.target.value })} style={{ ...ta, width: 70, padding: 5 }} /></span>
            )}
            <button className="btn small" disabled={!ed || i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="btn small" disabled={!ed || i === sheets.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className="btn small" disabled={!!busy} onClick={() => make([s.id])}>⬇ Bara detta</button>
          </div>
          {s.kind !== "stairs" && <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", margin: "10px 0" }}>
            {OPTS.filter(([k]) => s.kind !== "site" || k === "bg" || k === "dims").map(([k, l]) => (
              <label key={k} style={{ fontSize: 13 }}><input type="checkbox" disabled={!ed} checked={(s.opts?.[k] ?? SHEET_DEFAULTS[k]) === true} onChange={(e) => setOpt(s, k, e.target.checked)} /> {l}</label>
            ))}
          </div>}
          <textarea style={ta} rows={3} placeholder={`Kommentarer till ${s.kind === "stairs" ? "trappsektionen" : s.kind === "site" ? "tomtplanen" : planName(s.plan)} …`} value={s.comments || ""} disabled={!ed} onChange={(e) => setSheet(s.id, { comments: e.target.value })} />
          <Questions list={s.questions || []} ed={ed} onChange={(q) => setSheet(s.id, { questions: q })} title="Frågor" />
          {ed && <div style={{ marginTop: 8, textAlign: "right" }}>
            <button className="btn small" onClick={() => update({ sheets: [...sheets.slice(0, i + 1), { ...s, id: uid(), title: (s.title || "") + " (kopia)", questions: [] }, ...sheets.slice(i + 1)] })}>Kopiera blad</button>{" "}
            <button className="btn small danger" onClick={() => { if (confirm("Ta bort bladet?")) update({ sheets: sheets.filter((x) => x.id !== s.id) }); }}>Ta bort</button>
          </div>}
        </div>
      ))}
      {ed && floors.length > 0 && (
        <button className="btn" onClick={() => update({ sheets: [...sheets, { id: uid(), title: floors[0].title, plan: floors[0].planId, on: true, opts: { ...SHEET_DEFAULTS }, comments: "", questions: [] }] })}>+ Nytt blad</button>
      )}
      {ed && !sheets.some((x) => x.kind === "stairs") && (
        <button className="btn" style={{ marginLeft: 8 }} onClick={() => update({ sheets: [...sheets, { id: uid(), kind: "stairs", title: "Trappsektion", on: true, orient: "auto", comments: "", questions: [] }] })}>+ Trappsektion</button>
      )}
      {ed && !sheets.some((x) => x.kind === "site") && (
        <button className="btn" style={{ marginLeft: 8 }} onClick={() => update({ sheets: [...sheets, { id: uid(), kind: "site", title: "Tomtplan", on: true, orient: "auto", opts: { bg: false, dims: true }, comments: "", questions: [] }] })}>+ Tomtplan</button>
      )}
    </div>
  );
}

function Questions({ list, ed, onChange, title }) {
  const set = (id, p) => onChange(list.map((q) => (q.id === id ? { ...q, ...p } : q)));
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>{title}</div>
      {list.map((q) => (
        <div key={q.id} style={{ display: "flex", gap: 6, marginTop: 4 }}>
          <input style={{ ...ta, padding: 6 }} value={q.text || ""} disabled={!ed} onChange={(e) => set(q.id, { text: e.target.value })} placeholder="Fråga …" />
          <select disabled={!ed} value={q.status || "Öppen"} onChange={(e) => set(q.id, { status: e.target.value })} style={{ ...ta, width: "auto", padding: 6 }}><option>Öppen</option><option>Besvarad</option></select>
          {ed && <button className="btn small danger" onClick={() => onChange(list.filter((x) => x.id !== q.id))}>✕</button>}
        </div>
      ))}
      {ed && <button className="btn small" style={{ marginTop: 6 }} onClick={() => onChange([...list, { id: uid(), text: "", status: "Öppen" }])}>+ Fråga</button>}
    </div>
  );
}
