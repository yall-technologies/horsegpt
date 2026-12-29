import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { DayRow, LeagueGame } from "../domain/league";

export type League = {
  id: string; group_id: string; slug: string; name: string; about: string | null; kind: "league" | "club" | "watch"; game: LeagueGame | null; starts_on: string | null; ends_on: string | null;
  track: string | null; discipline: string | null; fan_kind: "horse" | "rider" | null; fan_name: string | null; members: number; joined: boolean; join_rule: "open" | "ask" | "invite"; tz: string;
};
/** Mine, or the open ones I haven't joined. */
export const leagueList = async (mine: boolean) => loadRows<League>((await db()).sb.rpc("race_league_list", { p_mine: mine }));
export const leagueDays = async (id: string) => loadRows<DayRow>((await db()).sb.rpc("race_league_days", { p_league: id }));

export type OneLeague = Omit<League, "members" | "joined"> & { lives: number; owner_id: string; last_season: string | null };
type Raw = Omit<OneLeague, "slug" | "name" | "about" | "join_rule" | "owner_id"> & { groups: { slug: string; name: string; about: string | null; join_rule: OneLeague["join_rule"]; owner_id: string } | null };
export async function oneLeague(id: string): Promise<{ state: Loaded<Raw>["state"] | "none"; league: OneLeague | null; role: string | null; invited: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { state: "none", league: null, role: null, invited: false };
  const { sb, userId } = await db();
  const r = await loadRows<Raw>(sb.from("race_leagues").select("id,group_id,kind,game,starts_on,ends_on,lives,track,discipline,fan_kind,fan_name,last_season,tz,groups(slug,name,about,join_rule,owner_id)").eq("id", id).limit(1));
  const row = r.rows[0];
  if (r.state !== "ok" || !row?.groups) return { state: r.state === "ok" ? "none" : r.state, league: null, role: null, invited: false };
  const { groups, ...rest } = row;
  const [role, seat] = await Promise.all([sb.rpc("group_role", { p_group: row.group_id }), loadRows<{ status: string }>(sb.from("group_members").select("status").eq("group_id", row.group_id).eq("user_id", userId ?? "").limit(1))]);
  return { state: "ok", league: { ...rest, ...groups }, role: (role.data as string | null) ?? null, invited: seat.rows[0]?.status === "invited" };
}
