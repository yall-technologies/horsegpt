import type { FormSpec } from "../spec";

export const MOVES = [
  { value: "used", label: "Used" }, { value: "bought", label: "Bought" }, { value: "moved", label: "Moved to another location" }, { value: "harvest", label: "Cut and baled here" },
  { value: "sold", label: "Sold" }, { value: "lost", label: "Lost or spoiled" },
] as const;
const STATES = [{ value: "here", label: "Here" }, { value: "lent", label: "Lent out" }, { value: "repair", label: "Being repaired" }, { value: "stolen", label: "Stolen" }, { value: "sold", label: "Sold" }] as const;

/** The kinds the gear list already had; any other kind is kept beside "other". */
const GEAR_KINDS: ReadonlySet<string> = new Set(["truck", "trailer", "tool"]);

export const STOCK_FORMS = {
  stockMove: {
    fn: "stock_change", once: "stock_change_once", title: "Used, bought or moved", save: "Save", saved: "Stock updated.",
    fields: [
      { key: "why", label: "What happened", kind: "choice", fixed: MOVES, required: true, half: true },
      { key: "amount", label: "How much", kind: "number", min: 0, required: true, half: true },
      { key: "to_site", label: "Moved to", kind: "choice", from: "sites", none: "Not a move", half: true },
      { key: "cents", label: "Price for each, if bought", kind: "money", half: true },
      { key: "from", label: "Bought from", kind: "text", max: 120 },
      { key: "note", label: "Note", kind: "text", max: 300 },
    ],
  },
  stockMore: {
    table: "inventory_items", title: "Where it's kept and more", save: "Save", saved: "Saved.",
    fields: [
      { key: "site_id", label: "Location", kind: "choice", from: "sites", none: "The barn itself", half: true },
      { key: "reorder_at", label: "Order more when this many are left", kind: "number", min: 0, half: true },
      { key: "sell_cents", label: "Price you sell it for", kind: "money", half: true },
      { key: "scoop_ounces", label: "Ounces in one scoop", kind: "number", min: 0, half: true },
      { key: "business", label: "Which business it belongs to", kind: "text", max: 80 },
      { key: "photo_path", label: "Photo of the bag or label", kind: "file", hint: "It shows beside the feed on the board." },
    ],
  },
  feedMore: {
    table: "feed_items", title: "Range, mixing and stock", save: "Save", saved: "Feed saved.",
    fields: [
      { key: "amount_to", label: "Up to how much", kind: "number", min: 0, hint: "For a range like 1 to 2 scoops. Leave it empty for one amount.", half: true },
      { key: "mix_step", label: "Which step when mixing", kind: "whole", min: 1, max: 20, hint: "1 goes in first.", half: true },
      { key: "stock_item_id", label: "Which stock it comes from", kind: "choice", from: "stock", none: "Not from stock", hint: "Its photo shows on the stall card." },
    ],
  },
  order: {
    table: "stock_orders", title: "Start an order", change: "Change the order", saved: "Order saved.", gone: "Order removed.",
    fields: [
      { key: "supplier", label: "Supplier", kind: "text", max: 120 },
      { key: "state", label: "Where it stands", kind: "choice", fixed: [{ value: "list", label: "Still a list" }, { value: "ordered", label: "Ordered" }], half: true },
      { key: "ordered_on", label: "Ordered on", kind: "date", half: true },
      { key: "note", label: "Note", kind: "long", max: 1000 },
    ],
  },
  orderLine: {
    table: "stock_order_lines", title: "Add to the order", change: "Change the line", saved: "Added to the order.", gone: "Taken off the order.",
    fields: [
      { key: "item_id", label: "From your stock", kind: "choice", from: "stock", none: "Something new" },
      { key: "name", label: "Name", kind: "text", required: true, max: 120 },
      { key: "amount", label: "How much", kind: "number", min: 0, required: true, half: true },
      { key: "unit", label: "Unit", kind: "text", max: 20, half: true },
      { key: "cost_cents", label: "Price for each", kind: "money", half: true },
      { key: "got", label: "How much came", kind: "number", min: 0, half: true },
    ],
  },
  tool: {
    table: "equipment", title: "Add a tool or machine", change: "Change the tool", saved: "Tool saved.", gone: "Tool removed.",
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, max: 120, ex: "John Deere 5075" },
      { key: "kind_key", label: "What it is", kind: "choice", from: "toolKinds", half: true },
      { key: "site_id", label: "Location", kind: "choice", from: "sites", none: "The barn itself", half: true },
      { key: "serial", label: "Serial number", kind: "text", max: 80, half: true },
      { key: "state", label: "Where it is now", kind: "choice", fixed: STATES, half: true },
      { key: "meter", label: "Hours or miles now", kind: "number", min: 0, half: true },
      { key: "meter_unit", label: "Counted in", kind: "choice", fixed: [{ value: "hours", label: "Hours" }, { value: "miles", label: "Miles" }], half: true },
      { key: "service_every", label: "Service every so many hours or miles", kind: "number", min: 1, half: true },
      { key: "service_days", label: "Or every so many days", kind: "whole", min: 1, half: true },
      { key: "serviced_at", label: "Last service at", kind: "number", min: 0, half: true },
      { key: "serviced_on", label: "Last service on", kind: "date", half: true },
      { key: "photo_paths", label: "Photos", kind: "photos" },
      { key: "notes", label: "Notes", kind: "long", max: 1000 },
    ],
    prep: (v) => ({ ...v, kind: GEAR_KINDS.has(String(v.kind_key)) ? v.kind_key : "other", state: v.state ?? "here", meter_unit: v.meter_unit ?? "hours" }),
  },
} as const satisfies Record<string, FormSpec>;
