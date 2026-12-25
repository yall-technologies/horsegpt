import type { Line } from "@/lib/people";

export type OwnerLine = { id: string; name: string; kind: "person" | "business"; share: number | null };

/** The owners on a horse's people list. The member who added the horse owns all of it until an owner is listed (2.108),
 *  so a horse with no owner line starts from them instead of a dead end. "me" is that member's stand-in line. */
export function ownersOnRecord(lines: { rows: Line[]; state: string }, access: string | null): OwnerLine[] {
  const listed = lines.rows.filter((l) => l.role === "owner" && l.status === "active")
    .map((l) => ({ id: l.id, name: l.name, kind: l.party_kind, share: l.share_pct }));
  if (listed.length > 0 || lines.state !== "ok" || access !== "Full owner") return listed;
  return [{ id: "me", name: "You (owner on record)", kind: "person", share: 100 }];
}
