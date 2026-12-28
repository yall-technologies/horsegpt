// Which words an open visit sheet shows: what waits on this phone, what the server has, or what is being typed.
import type { Visit } from "./types";
import type { VisitFields } from "./visit-item";

export const fieldsOf = (v: Visit): VisitFields => ({
  horse_id: v.pro_horse_id, visited_on: v.visited_on, stop_id: v.stop_id, owner_said: v.owner_said ?? "", found: v.found ?? "", means: v.means ?? "", plan: v.plan ?? "",
  work: v.work, charge_cents: v.charge_cents, next_on: v.next_on ?? "",
});

/** turn goes up when the boxes must be drawn again. from: the save or server copy shown. saved: the server copy seen when this phone's words took over. */
export type Sheet = { turn: number; fields: VisitFields | null; from: string; saved: string | null; typed: boolean; mine: string | null };
export type Now = { waiting: { at: string; fields: VisitFields } | null; saved: { at: string; fields: VisitFields } | null; cleared: (at: string) => boolean };

const PHONE = "phone:", SERVER = "server:";
export const openSheet = ({ saved }: Pick<Now, "saved">): Sheet => ({ turn: 0, fields: saved?.fields ?? null, from: `${SERVER}${saved?.at ?? ""}`, saved: saved?.at ?? null, typed: false, mine: null });

/** Something was typed: from here the boxes are the member's own until they save. */
export const typedOn = (s: Sheet): Sheet => (s.typed && !s.mine ? s : { ...s, typed: true, mine: null });
/** Save was pressed. What is in the boxes is now that save. */
export const pressedSave = (s: Sheet, at: string, fields: VisitFields, saved: string | null): Sheet => ({ ...s, fields, typed: true, mine: at, saved });
/** The save landed, here or on the phone, and nothing was typed since. */
export const settled = (s: Sheet, at: string): Sheet => (s.mine === at ? { ...s, typed: false, mine: null, from: `${PHONE}${at}` } : s);

const same = (a: VisitFields | null, b: VisitFields): boolean => JSON.stringify(a && { ...a, work: [...a.work].sort() }) === JSON.stringify({ ...b, work: [...b.work].sort() });
const show = (s: Sheet, from: string, fields: VisitFields, saved: string | null): Sheet => ({ ...s, from, saved, turn: same(s.fields, fields) ? s.turn : s.turn + 1, fields });

/** What the sheet should be, given what the phone and the server have right now. Gives the same one back when nothing changes. */
export function nextSheet(was: Sheet, now: Now): Sheet {
  const s = now.waiting && was.mine === now.waiting.at ? settled(was, now.waiting.at) : was;
  if (s.typed) return s;
  if (now.waiting) return s.from === `${PHONE}${now.waiting.at}` ? s : show(s, `${PHONE}${now.waiting.at}`, now.waiting.fields, now.saved?.at ?? null);
  if (!now.saved || s.from === `${SERVER}${now.saved.at}`) return s;
  // Sent, but this screen still has the server's copy from before: hold on to the sent words until the new copy comes.
  const held = s.from.startsWith(PHONE) && now.saved.at === s.saved && !now.cleared(s.from.slice(PHONE.length));
  return held ? s : show(s, `${SERVER}${now.saved.at}`, now.saved.fields, now.saved.at);
}
