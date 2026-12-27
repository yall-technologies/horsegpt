import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "@core/desk/call";
import { isId } from "@core/desk/form";

export type Board = { leads: boolean; inside: boolean; riders: number; asked: number; books_waiting: number; service_waiting: number; owed_cents: number };
export type Office = { group_id: string; kind: string; org: string | null; county: string | null; season_from: string; season_to: string };
export type Group = { id: string; name: string; slug: string };
export type Club = { id: string; name: string; slug: string | null; me: string; board: Board; leads: boolean; office: Office | null };
export const OFFICE_COLUMNS = "group_id,kind,org,county,season_from,season_to";

/** One club by its group id, or by the group's short name (notices use that). Nothing when it isn't for this viewer. */
export const clubFor = cache(async (key: string): Promise<Club | null> => {
  const { sb, userId } = await db();
  if (!userId) return null;
  const asked = sb.from("groups").select("id,name,slug");
  const group = (await loadRows<Group>(isId(key) ? asked.eq("id", key) : asked.eq("slug", key))).rows[0];
  const id = group?.id ?? (isId(key) ? key : null);
  if (!id) return null;
  const [board, office] = await Promise.all([ask<Board | null>("club_board", { p_group: id }), loadRows<Office>(sb.from("club_offices").select(OFFICE_COLUMNS).eq("group_id", id))]);
  if (board.state === "error") throw new Error("club_board");
  const b = board.rows[0];
  return b ? { id, name: group?.name ?? "Your club", slug: group?.slug ?? null, me: userId, board: b, leads: b.leads, office: office.rows[0] ?? null } : null;
});
