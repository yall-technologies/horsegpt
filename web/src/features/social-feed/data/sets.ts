import "server-only";
import type { SetKind } from "@/lib/social-more";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "./call";

export type SetCard = { id: string; kind: SetKind; name: string; about: string | null; owner_id: string; owner_name: string; mine: boolean; asked: boolean; posts: number; people: { id: string; name: string; asked: boolean }[] | null };
/** Series, podcasts or folders: everybody's, or one member's. A folder only ever shows to its own people. */
export const setCards = (kind: SetKind, owner?: string) => ask<SetCard>("set_cards", { p_kind: kind, p_owner: owner ?? null });
export const setCard = async (id: string) => (await ask<SetCard>("set_cards", { p_kind: "folder", p_owner: null, p_id: id })).rows[0] ?? null;

/** Which of my own series, podcasts and folders already hold a post. */
export async function setsHolding(post: string): Promise<Set<string>> {
  const { sb } = await db();
  return new Set((await loadRows<{ set_id: string }>(sb.from("post_set_items").select("set_id").eq("post_id", post))).rows.map((r) => r.set_id));
}
