// In-app text prompt. window.prompt() is blocked/ignored on iPad & iPhone (home-screen app, "prevent additional dialogs",
// embedded views) and just returns null – so renaming/commenting silently did nothing. `ask(msg, def)` = Promise<string|null>.
import { useEffect, useRef, useState } from "react";

let open = null;
export function ask(msg, def = "") {
  return new Promise((resolve) => {
    if (open) open({ msg, def: def ?? "", resolve });
    else resolve(typeof window.prompt === "function" ? window.prompt(msg, def) : null);
  });
}

export function AskHost() {
  const [q, setQ] = useState(null);
  const [val, setVal] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    open = (x) => { setVal(String(x.def)); setQ(x); };
    return () => { open = null; };
  }, []);
  useEffect(() => { if (q) setTimeout(() => { ref.current?.focus(); ref.current?.select?.(); }, 30); }, [q]);
  if (!q) return null;
  const done = (v) => { const r = q.resolve; setQ(null); r(v); };
  const multi = q.msg.includes("Kommentar") || q.msg.includes("Fråga") || q.msg.includes("Svar");
  const field = { width: "100%", boxSizing: "border-box", font: "inherit", fontSize: 16, padding: "10px 12px",
    border: "1px solid #5A7A8C", borderRadius: 8, background: "#fff", color: "#33312E" };
  const btn = { font: "inherit", fontSize: 15, padding: "9px 16px", borderRadius: 8, border: "1px solid #5A7A8C", background: "#fff", color: "#33312E", cursor: "pointer" };
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(40,38,34,.45)",
      display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "12vh 16px 16px" }}
      onClick={(e) => { if (e.target === e.currentTarget) done(null); }}>
      <div style={{ background: "#FAF8F3", borderRadius: 12, padding: 18, width: "min(460px,100%)", boxShadow: "0 10px 40px rgba(0,0,0,.3)" }}>
        <div style={{ marginBottom: 10, fontSize: 15, lineHeight: 1.35 }}>{q.msg}</div>
        {multi
          ? <textarea ref={ref} rows={4} value={val} onChange={(e) => setVal(e.target.value)} style={field}
              onKeyDown={(e) => { if (e.key === "Escape") done(null); }} />
          : <input ref={ref} value={val} onChange={(e) => setVal(e.target.value)} style={field}
              onKeyDown={(e) => { if (e.key === "Enter") done(val); else if (e.key === "Escape") done(null); }} />}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
          <button style={btn} onClick={() => done(null)}>Avbryt</button>
          <button style={{ ...btn, background: "#5A7A8C", color: "#fff" }} onClick={() => done(val)}>OK</button>
        </div>
      </div>
    </div>
  );
}
