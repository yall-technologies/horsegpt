// Logs made with no signal wait on this phone, oldest first, and go in when it is back. Each carries the id of its tap, so a line that
// did reach the server before the signal dropped is not saved twice. They belong to the member who made them: `who` is that member's id, and
// nobody else signed in on the same phone reads or sends them.
export type KeepKind = "use" | "care" | "weight" | "note" | "check";
export type Kept = { kind: KeepKind; at: string; fields: [string, string][]; why?: string };
const keyFor = (who: string) => `horsegpt-stock-kept:${who}`;
export const KEPT_EVENT = "stock-kept";
export type Answer = { ok: boolean; message: string; wait?: boolean } | null;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readKept(store: Store, who: string): Kept[] {
  try { const v: unknown = JSON.parse(store.getItem(keyFor(who)) ?? "[]"); return Array.isArray(v) ? (v as Kept[]) : []; } catch { return []; }
}
/** False when the phone has no room, so the screen never says a line is kept when it isn't. */
export function writeKept(store: Store, who: string, list: Kept[]): boolean {
  try { if (list.length) store.setItem(keyFor(who), JSON.stringify(list)); else store.removeItem(keyFor(who)); return true; } catch { return false; }
}
export const keep = (store: Store, who: string, line: Kept) => writeKept(store, who, [...readKept(store, who), line]);
export const fieldsOf = (f: FormData): [string, string][] => [...f.entries()].flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : []));
export function formOf(fields: [string, string][]): FormData { const f = new FormData(); for (const [k, v] of fields) f.append(k, v); return f; }
/** Sends the lines in order. It stops at the first one that can't reach the server, or that the server says to hold (wait); a line the server refuses stays, with the reason. */
export async function sendKept(store: Store, who: string, send: (line: Kept) => Promise<Answer>): Promise<{ sent: number; left: Kept[] }> {
  let sent = 0;
  for (const line of readKept(store, who).filter((l) => !l.why)) {
    let r: Answer;
    try { r = await send(line); } catch { break; }
    if (!r || r.wait) break;
    const rest = readKept(store, who), at = rest.findIndex((l) => l.at === line.at && l.kind === line.kind);
    if (at < 0) continue;
    if (r.ok) { rest.splice(at, 1); sent++; } else rest[at] = { ...line, why: r.message || "It wasn't saved." };
    writeKept(store, who, rest);
  }
  return { sent, left: readKept(store, who) };
}
