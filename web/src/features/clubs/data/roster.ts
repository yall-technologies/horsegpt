import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "@core/desk/call";

export type Rider = { id: string; name: string; child: boolean; mine: boolean; status: "asked" | "in"; school: string | null; grade: string | null; joined_on: string; office: string | null; has_health: boolean; owes_cents: number; projects: number; service_minutes: number };
/** The riders this viewer may see: all of them for a leader, only their own for a family. */
export const roster = cache((group: string) => ask<Rider>("club_roster", { p_group: group }));

export async function oneRider(group: string, rider: string): Promise<Rider | null> {
  return (await roster(group)).rows.find((r) => r.id === rider) ?? null;
}

/** Whether I'm a rider here myself, and whether I'm in the club's group. */
export async function myStanding(group: string, me: string): Promise<{ riding: boolean; inGroup: boolean }> {
  const { sb } = await db();
  const [self, member] = await Promise.all([
    loadRows<{ id: string; status: string }>(sb.from("club_riders").select("id,status").eq("group_id", group).eq("member_id", me)),
    loadRows<{ user_id: string }>(sb.from("group_members").select("user_id").eq("group_id", group).eq("user_id", me).eq("status", "active")),
  ]);
  return { riding: self.rows.some((r) => r.status !== "left"), inGroup: member.rows.length > 0 };
}
export type Kid = { child_id: string; first_name: string; moved_at: string | null };
export const myKids = async (): Promise<Kid[]> => (await ask<Kid>("my_children")).rows.filter((k) => !k.moved_at);
