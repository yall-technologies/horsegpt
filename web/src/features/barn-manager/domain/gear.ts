import { STOCK_FORMS } from "./forms/stock.ts";
import { labelOf } from "./lists.ts";
import { serviceDue, type Serviced } from "./service.ts";

/** The kinds the tack screen is for. The tools list leaves these out. */
export const TACK_KINDS: ReadonlySet<string> = new Set(["saddle", "bridle", "tack", "blanket"]);
const STATES = STOCK_FORMS.tool.fields.find((f) => f.key === "state")?.fixed;

type Machine = Serviced & { id: string; name: string; state: string };
type OpenRepair = { id: string; title: string; equipment_id: string | null };
type Item = { id: string; name: string; details: { lent?: { to: string } | null } };
export type Tag = { words: string; tone: "danger" | "warn" };
export type Attention = { key: string; name: string; href: string; tags: Tag[]; service?: string; lentTo?: string; on?: string };

/** What somebody should look at: service coming up, things that aren't here, broken machines and things lent out. */
export function needsAttention({ machines, repairs, items }: { machines: Machine[]; repairs: OpenRepair[]; items: Item[] }, today: string, warnDays: number): Attention[] {
  const lentTo = new Map(items.flatMap((i) => (i.details.lent ? [[i.id, i.details.lent.to] as const] : [])));
  const out: Attention[] = machines.flatMap((m) => {
    const due = serviceDue(m, today, warnDays);
    const late = due.state === "due" || due.state === "soon";
    const tags: Tag[] = [];
    if (late) tags.push({ words: due.state === "due" ? "Service due" : "Service soon", tone: due.state === "due" ? "danger" : "warn" });
    if (m.state !== "here") tags.push({ words: labelOf(STATES, m.state), tone: "warn" });
    else if (lentTo.has(m.id)) tags.push({ words: "Lent out", tone: "warn" });
    return tags.length ? [{ key: m.id, name: m.name, href: `/barn/machines#${m.id}`, tags, service: late ? due.words : undefined, lentTo: lentTo.get(m.id) }] : [];
  });
  // A repair on tack or on a place is on the repairs screen; only machines are gathered here.
  const names = new Map(machines.map((m) => [m.id, m.name]));
  for (const r of repairs) {
    const on = r.equipment_id ? names.get(r.equipment_id) : undefined;
    if (on) out.push({ key: r.id, name: r.title, href: "/barn/repairs", tags: [{ words: "Needs fixing", tone: "warn" }], on });
  }
  // Lent from the tack screen, and not already listed above as a machine.
  for (const i of items) {
    const to = lentTo.get(i.id);
    if (to !== undefined && !names.has(i.id)) out.push({ key: i.id, name: i.name, href: "/barn/tack", tags: [{ words: "Lent out", tone: "warn" }], lentTo: to });
  }
  return out;
}
