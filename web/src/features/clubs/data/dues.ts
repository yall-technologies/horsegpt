import "server-only";
import { db } from "@core/data/db";
import { loadAll } from "@core/data/safe";

export type Due = { id: string; rider_id: string; what: string; amount_cents: number; due_on: string; paid_on: string | null; how: string | null };

export async function dues(group: string) {
  const { sb } = await db();
  return loadAll<Due>((from, to) => sb.from("club_dues").select("id,rider_id,what,amount_cents,due_on,paid_on,how").eq("group_id", group).order("due_on", { ascending: false }).order("id").range(from, to));
}
