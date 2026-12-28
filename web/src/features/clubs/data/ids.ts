import "server-only";
import { ask } from "@core/desk/call";
import { isId } from "@core/desk/form";

type IdFn = "my_clubs_seen" | "my_led_clubs" | "my_club_riders";

/** A database list of ids, as plain strings. */
export async function idList(fn: IdFn): Promise<string[]> {
  const { rows } = await ask<string | Record<string, string>>(fn);
  return rows.map((r) => (typeof r === "string" ? r : r[fn])).filter(isId);
}
