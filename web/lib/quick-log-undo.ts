// The note a Quick log save hands back so Undo can remove exactly what was made. Pure, so it is unit-tested.
export type UndoKind = "reading" | "care" | "feed" | "event" | "expense" | "invoice" | "share" | "ride";
const KINDS: UndoKind[] = ["reading", "care", "feed", "event", "expense", "invoice", "share", "ride"];
const UUID = /^[0-9a-f-]{36}$/i;
const SHARE = /^[0-9a-f-]{36}\/care-share\/\d+-[A-Za-z0-9_-]+\.csv$/;
export function decodeToken(raw: string): { k: UndoKind; ids: string[] } | null {
  try {
    const o = JSON.parse(String(raw).slice(0, 8000)) as { k?: unknown; ids?: unknown };
    if (typeof o.k !== "string" || !KINDS.includes(o.k as UndoKind) || !Array.isArray(o.ids) || !o.ids.length || o.ids.length > 200) return null;
    const ids = o.ids.map(String);
    if (!ids.every((i) => (o.k === "share" ? SHARE.test(i) : UUID.test(i)))) return null;
    return { k: o.k as UndoKind, ids };
  } catch { return null; }
}
