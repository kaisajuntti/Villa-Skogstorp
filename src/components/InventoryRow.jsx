// One editable inventory card – used on a room's Dokument tab and on the Inventarier page.
// Fields are drafted locally and written (debounced) through onPatch.
import { useState, useRef, useEffect } from "react";
import { inInventory, itemDesc, fmtKr, LISTED_FILL } from "../planner/inventory.js";

export default function InventoryRow({ it, meta = {}, ro, onPatch, editName = false, children }) {
  const [draft, setDraft] = useState({}); // edited here → wins over the stored value
  const pending = useRef({});
  const timer = useRef(null);
  const patchRef = useRef(onPatch);
  patchRef.current = onPatch;
  const flush = () => {
    clearTimeout(timer.current);
    if (!Object.keys(pending.current).length) return;
    const p = pending.current;
    pending.current = {};
    patchRef.current(p);
  };
  useEffect(() => flush, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v, now) => {
    setDraft((d) => ({ ...d, [k]: v }));
    pending.current[k] = v;
    clearTimeout(timer.current);
    if (now) flush(); else timer.current = setTimeout(flush, 600);
  };
  const val = (k, stored) => draft[k] ?? stored ?? "";
  const on = draft.noinv === undefined ? inInventory(it) : !draft.noinv;
  const name = val("t", it.t), desc = val("desc", itemDesc(it, meta)), price = val("price", it.price), url = val("url", it.url ?? meta.url);
  const size = it.w ? <span className="mono" style={{ color: "var(--muted)", fontSize: 13 }}>{it.w}×{it.h} mm</span> : null;
  return (
    <div className="card" style={on ? { borderLeft: `8px solid ${LISTED_FILL}` } : { opacity: 0.6 }}>
      <div className="row" style={{ alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {editName && !ro
          ? <input type="text" className="grow" placeholder="Namn …" value={name} onBlur={flush} onChange={(e) => set("t", e.target.value)} style={{ fontWeight: 600 }} />
          : <div className="grow"><strong>{name.trim() || "(namnlöst objekt)"}</strong></div>}
        {size}
        {!ro && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={on} onChange={(e) => set("noinv", !e.target.checked, true)} />
            I listan (PDF)
          </label>
        )}
      </div>
      {ro ? (
        <>
          {desc ? <div style={{ marginTop: 6, fontSize: 13, color: "var(--muted)", whiteSpace: "pre-wrap" }}>{desc}</div> : null}
          {price ? <div className="mono" style={{ marginTop: 4, fontSize: 13 }}>{fmtKr(price)}</div> : null}
          {url ? <div style={{ marginTop: 4 }}><a href={url} target="_blank" rel="noreferrer">{url} ↗</a></div> : null}
        </>
      ) : (
        <>
          <textarea placeholder="Beskrivning – vad det ska vara, mått, modell …" value={desc} rows={Math.max(2, desc.split("\n").length)}
            style={{ display: "block", width: "100%", minHeight: 0, marginTop: 8 }} onBlur={flush} onChange={(e) => set("desc", e.target.value)} />
          <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>Pris (kr)
              <input type="text" inputMode="decimal" value={price} onBlur={flush} onChange={(e) => set("price", e.target.value)} style={{ width: 110 }} />
            </label>
            <input type="url" className="grow" placeholder="https:// (länk, valfritt)" value={url} onBlur={flush} onChange={(e) => set("url", e.target.value)} />
            {url ? <a href={url} target="_blank" rel="noreferrer">Öppna ↗</a> : null}
          </div>
        </>
      )}
      {children}
    </div>
  );
}
