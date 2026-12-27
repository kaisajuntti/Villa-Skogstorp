// All inventory in one place: every object drawn on the three floor plans, grouped by floor and room,
// plus things that are not drawn (space:inventory.extra).
import { useMemo, useState } from "react";
import { useSpace, updatePlanItem } from "../state.js";
import { canEdit } from "../config.js";
import { PLAN_FLOOR, useFloorPlan, areaNames } from "../floorRooms.js";
import { areaGrid, regionAt, regionRects } from "../planner/geom.js";
import { buildPlanSvg } from "../planner/planSvg.js";
import { inventoryRows, inInventory, itemDesc, priceSum, fmtKr } from "../planner/inventory.js";
import InventoryRow from "../components/InventoryRow.jsx";

// Objects of a floor plan per room (by the object's centre; first matching room wins).
function byRoom(plan) {
  if (!plan?.room) return [];
  const areas = plan.areas || [], names = areaNames(areas), grid = areas.length ? areaGrid(plan.room, plan.walls || []) : null;
  const rects = areas.map((a) => {
    const regs = [a, ...(a.extra || [])].map((p) => regionAt(grid, p.x, p.y)).filter((r) => r >= 0);
    return regs.length ? regionRects(grid, regs, 0) : [];
  });
  const groups = areas.map((a) => ({ id: a.id, title: names[a.id], items: [] }));
  const rest = { id: "rest", title: "Övrigt", items: [] };
  const find = (x, y, pad) => rects.findIndex((rs) => rs.some((r) => x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad));
  for (const it of plan.items || []) {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    let i = find(cx, cy, 0);
    if (i < 0) i = find(cx, cy, 200);
    (groups[i] || rest).items.push(it);
  }
  return [...groups, rest].filter((g) => g.items.length);
}

function MiniMap({ plan, it }) {
  const svg = useMemo(() => buildPlanSvg({ room: plan.room, openings: plan.openings || [], items: plan.items || [], walls: plan.walls || [],
    embedBg: false, focus: [[it.x, it.y, it.x + it.w, it.y + it.h]] }), [plan, it]);
  return <div style={{ marginTop: 8, maxWidth: 380 }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

const FILTERS = [["all", "Alla"], ["on", "I listan"], ["off", "Inte i listan"]];

export default function Inventory() {
  const ro = !canEdit();
  const [space, update] = useSpace("inventory");
  const k = useFloorPlan("u-k-hela"), p1 = useFloorPlan("u-p1-hela"), p2 = useFloorPlan("u-p2-hela");
  const [filter, setFilter] = useState("all");
  const [floorSel, setFloorSel] = useState("");
  const [q, setQ] = useState("");
  const [map, setMap] = useState(null);
  const floors = useMemo(() => [["u-k-hela", k], ["u-p1-hela", p1], ["u-p2-hela", p2]].map(([id, plan]) => ({ id, plan, title: PLAN_FLOOR[id].title, rooms: byRoom(plan) })), [k, p1, p2]);
  if (!space || k === null || p1 === null || p2 === null) return <div className="page"><p className="sub">Laddar …</p></div>;
  const extra = space.extra || [];
  const setExtra = (next) => update({ extra: next });
  const match = (it) => (filter === "all" || (filter === "on") === inInventory(it))
    && (!q.trim() || [it.t, itemDesc(it)].join(" ").toLowerCase().includes(q.trim().toLowerCase()));

  const pdfGroups = () => [
    ...floors.flatMap((f) => f.rooms.map((r) => ({ title: f.title + " · " + r.title, rows: inventoryRows(r.items) }))),
    { title: "Inte inritade", rows: inventoryRows(extra) },
  ];
  const listed = pdfGroups().flatMap((g) => g.rows);
  const savePdf = async () => (await import("../planner/inventoryPdf.js")).saveInventoryPdf(pdfGroups());
  const add = () => setExtra([...extra, { id: "x" + Date.now().toString(36), t: "", desc: "" }]);
  const extraShown = floorSel && floorSel !== "extra" ? [] : extra.filter(match);

  return (
    <div className="page">
      <h1>Inventarier</h1>
      <p className="sub">Allt som är inritat på de tre planerna, plus sådant du lägger till själv. Ändringar här syns även på planritningen.</p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {FILTERS.map(([id, label]) => <button key={id} className={"btn" + (filter === id ? " primary" : "")} onClick={() => setFilter(id)}>{label}</button>)}
        <select value={floorSel} onChange={(e) => setFloorSel(e.target.value)} style={{ padding: "8px 10px" }}>
          <option value="">Alla våningar</option>
          {floors.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
          <option value="extra">Inte inritade</option>
        </select>
        <input type="text" className="grow" placeholder="Sök …" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong className="grow">{listed.length} i listan · summa {fmtKr(priceSum(listed))}</strong>
        {!ro && <button className="btn" onClick={add}>+ Lägg till inventarie</button>}
        <button className="btn primary" disabled={!listed.length} onClick={savePdf}>⬇ PDF</button>
      </div>

      {extraShown.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <h2>Inte inritade</h2>
          <div className="cardlist">
            {extraShown.map((it) => (
              <InventoryRow key={it.id} it={it} ro={ro} editName onPatch={(p) => setExtra(extra.map((e) => (e.id === it.id ? { ...e, ...p } : e)))}>
                {!ro && <button className="btn small danger" style={{ marginTop: 8 }} onClick={() => { if (confirm("Ta bort " + (it.t || "inventarien") + "?")) setExtra(extra.filter((e) => e.id !== it.id)); }}>Ta bort</button>}
              </InventoryRow>
            ))}
          </div>
        </div>
      )}

      {floors.filter((f) => !floorSel || floorSel === f.id).map((f) => {
        const rooms = f.rooms.map((r) => ({ ...r, shown: r.items.filter(match) })).filter((r) => r.shown.length);
        if (!rooms.length) return null;
        return (
          <div key={f.id} style={{ marginTop: 26 }}>
            <h2>{f.title}</h2>
            {rooms.map((r) => (
              <div key={r.id}>
                <h3 style={{ margin: "16px 0 8px" }}>{r.title}</h3>
                <div className="cardlist">
                  {r.shown.map((it) => {
                    const key = f.id + ":" + it.id;
                    return (
                      <InventoryRow key={key} it={it} ro={ro} editName onPatch={(p) => updatePlanItem(f.id, it.id, p)}>
                        <button className="btn small" style={{ marginTop: 8 }} onClick={() => setMap(map === key ? null : key)}>{map === key ? "Dölj kartan" : "Visa på kartan"}</button>
                        {map === key && <MiniMap plan={f.plan} it={it} />}
                      </InventoryRow>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
