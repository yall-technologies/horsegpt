// Logs made with no signal wait on this phone, oldest first, and go in when it is back. Each carries the id of its tap, so a line that
// did reach the server before the signal dropped is not saved twice.
export type KeepKind = "use" | "care" | "weight" | "note" | "check";
export type Kept = { kind: KeepKind; at: string; fields: [string, string][]; why?: string };
const KEY = "horsegpt-stock-kept";
export const KEPT_EVENT = "stock-kept";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readKept(store: Store): Kept[] {
  try { const v: unknown = JSON.parse(store.getItem(KEY) ?? "[]"); return Array.isArray(v) ? (v as Kept[]) : []; } catch { return []; }
}
/** False when the phone has no room, so the screen never says a line is kept when it isn't. */
export function writeKept(store: Store, list: Kept[]): boolean {
  try { if (list.length) store.setItem(KEY, JSON.stringify(list)); else store.removeItem(KEY); return true; } catch { return false; }
}
export const keep = (store: Store, line: Kept) => writeKept(store, [...readKept(store), line]);
export const fieldsOf = (f: FormData): [string, string][] => [...f.entries()].flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : []));
export function formOf(fields: [string, string][]): FormData { const f = new FormData(); for (const [k, v] of fields) f.append(k, v); return f; }
/** Sends the lines in order. It stops at the first one that can't reach the server; a line the server refuses stays, with the reason. */
export async function sendKept(store: Store, send: (line: Kept) => Promise<{ ok: boolean; message: string } | null>): Promise<{ sent: number; left: Kept[] }> {
  let sent = 0;
  for (const line of readKept(store).filter((l) => !l.why)) {
    let r: { ok: boolean; message: string } | null;
    try { r = await send(line); } catch { break; }
    const rest = readKept(store), at = rest.findIndex((l) => l.at === line.at && l.kind === line.kind);
    if (at < 0) continue;
    if (r?.ok) { rest.splice(at, 1); sent++; } else rest[at] = { ...line, why: r?.message ?? "It wasn't saved." };
    writeKept(store, rest);
  }
  return { sent, left: readKept(store) };
}
