// Inventory rules shared by the planner, the Dokument tab and the PDFs.
// Per object (stored on the item in the plan record, so it follows the object in every view):
//   desc   free, multi-line description (printed in the inventory list)
//   noinv  true = only drawn on the plan, never listed; false = listed; absent = default
// Stairs are drawn objects, not inventory, so they are off by default.
export const inInventory = (it) => (it.noinv === undefined ? !(it.stair || /^trappa/.test(it.id || "")) : !it.noinv);
// Older comments were typed per room on the space record (inventory[id].note) – used until desc is set.
export const itemDesc = (it, meta) => it.desc ?? meta?.note ?? "";
// The listed rows: drawn objects that are switched on and have something to say (a name, text or link).
export function inventoryRows(items, inventory = {}) {
  return (items || []).filter((it) => it && inInventory(it)).map((it) => {
    const meta = inventory[it.id] || {};
    let desc = String(itemDesc(it, meta)).trim(), name = String(it.t || "").trim();
    const url = meta.url || "";
    if (!name && desc) { const [first, ...rest] = desc.split("\n"); name = first.trim(); desc = rest.join("\n").trim(); }
    return { id: it.id, name, desc, url, w: it.w, h: it.h };
  }).filter((r) => r.name || r.url);
}
