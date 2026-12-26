import "server-only";
import { cache } from "react";
import { loadRows } from "@core/data/safe";
import { forgetCached, shortCached } from "@core/data/user-cache";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { fromMade, resolveApps } from "../domain/resolve-apps";
import { seedRows } from "../domain/seed-rows";
import type { AppRow, MadeAppRow, StoreData } from "../domain/types";

const KEPT_MS = 15_000;
const cacheKey = (userId: string) => `apps:${userId}`;
// Used only when the settings can't be read; Admin's numbers win whenever they can.
const UNREAD = { app_pins_max: 8, app_recent_max: 0 };

async function read(): Promise<StoreData> {
  const sb = await supabaseServer();
  const [list, made, saved, limits, reviewsOn, makingOn] = await Promise.all([
    loadRows<AppRow>(sb.rpc("app_list")),
    loadRows<MadeAppRow>(sb.rpc("mini_app_list", { p_scope: "picked" })),
    loadRows<{ id: string }>(sb.from("member_app_choices").select("id").not("pin_saved_at", "is", null).limit(1)),
    liveNumbers(["app_pins_max", "app_recent_max"]).catch(() => UNREAD),
    readLiveFlag("app_reviews"), readLiveFlag("mini_apps"),
  ]);
  const fromDb = list.rows.length > 0;
  return {
    apps: [...resolveApps(fromDb ? list.rows : seedRows()), ...(makingOn ? made.rows.map(fromMade) : [])],
    pinsMax: limits.app_pins_max, recentMax: limits.app_recent_max, reviewsOn, makingOn,
    fromAccount: !fromDb || saved.rows.length > 0,
  };
}

/** The Apps list for this member, with their own picks. Kept a few seconds; a change of theirs clears it. */
export const loadStore = cache((userId: string): Promise<StoreData> => shortCached(cacheKey(userId), KEPT_MS, read));
export const forgetStore = (userId: string) => forgetCached(cacheKey(userId));
