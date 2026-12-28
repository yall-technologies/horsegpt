import "server-only";
import { cache } from "react";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { listKey, type ListDetail, type ListEntry, type OwnList, type RideList } from "../domain/ride-lists";

type Row = { id: string; user_id: string | null; key: string; label: string; detail: unknown; is_public: boolean };
const MOST = 500;
const DUPLICATE = "23505";

/** One list: the built-in entries first, then the member's own, then ones other members share. */
const readList = cache(async (list: RideList): Promise<Loaded<Row & { mine: boolean }>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("ride_lists").select("id,user_id,key,label,detail,is_public").eq("list", list).eq("active", true)
    .order("user_id", { nullsFirst: true }).order("position").order("label").limit(MOST);
  const out = loaded((data ?? []) as Row[], error, `ride list ${list}`);
  return { rows: out.rows.map((r) => ({ ...r, mine: r.user_id === userId })), failed: out.failed };
});

/** @param others also entries other members share (off: only the built-in ones and mine) */
export async function rideList<L extends RideList>(list: L, others = false): Promise<Loaded<ListEntry<L>>> {
  const { rows, failed } = await readList(list);
  return {
    failed,
    rows: rows.filter((r) => others || r.mine || r.user_id === null)
      .map((r) => ({ id: r.id, key: r.key, label: r.label, detail: (r.detail ?? {}) as ListDetail[L], mine: r.mine, builtIn: r.user_id === null, isPublic: r.is_public })),
  };
}

/** Adds (or changes) one of my own entries and returns its key. */
export async function saveOwnEntry<L extends OwnList>(list: L, label: string, detail: ListDetail[L], isPublic = true): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const key = listKey(label);
  if (key.length < 2) return { ok: false, error: "Give it a name with letters in it." };
  const { error } = await sb.from("ride_lists").insert({ user_id: userId, list, key, label: label.trim(), detail, is_public: isPublic });
  if (error?.code === DUPLICATE) {
    const again = await sb.from("ride_lists").update({ label: label.trim(), detail, is_public: isPublic, active: true }).eq("user_id", userId).eq("list", list).eq("key", key);
    return again.error ? savedError(again.error, `ride list ${list}`) : { ok: true, id: key };
  }
  if (error?.message.includes("HG_LIST_LIMIT")) return { ok: false, error: "You've added as many of your own as one account holds. Remove one first." };
  return error ? savedError(error, `ride list ${list}`) : { ok: true, id: key };
}

export async function removeOwnEntry(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("ride_lists").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) return savedError(error, "remove list entry");
  return data?.length ? { ok: true, id } : { ok: false, error: "That one isn't yours to remove." };
}
