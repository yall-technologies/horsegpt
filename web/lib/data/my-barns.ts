import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

export type MyBarn = {
  barn_id: string; name: string; slug: string | null; my_role: string; acts_for_owner: boolean;
  can_see_health: boolean; can_see_money: boolean; can_edit: boolean;
};

/** Every barn the signed-in member owns, works at or boards at. Asked for once per page, however many parts need it. */
export const myBarns = cache(async (): Promise<Loaded<MyBarn>> => {
  const { sb, userId } = await db();
  return userId ? loadRows<MyBarn>(sb.rpc("my_barns")) : { rows: [], state: "ok" };
});
