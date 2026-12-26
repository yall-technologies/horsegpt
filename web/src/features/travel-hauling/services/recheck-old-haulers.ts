import "server-only";
import { after } from "next/server";
import { supabaseService } from "@core/supabase/service";
import type { HaulerRecord } from "../server/hauler-records";
import { checkHauler } from "./check-hauler";

const DAY_MS = 86_400_000;
const AT_ONCE = 5;

/** Once the page is sent, checks again the records older than the Admin setting, a few at a time. Insurance can lapse any day. */
export function recheckOldHaulers(records: HaulerRecord[]): void {
  if (!records.length) return;
  after(async () => {
    const { data } = (await supabaseService()?.from("system_settings").select("value").eq("key", "hauler_check_days").maybeSingle()) ?? { data: null };
    const days = Number(data?.value);
    if (!(days > 0)) return;
    const old = records.filter((r) => Date.now() - Date.parse(r.checkedAt) > days * DAY_MS).slice(0, AT_ONCE);
    await Promise.all(old.map((r) => checkHauler(r.userId, r.usdot)));
  });
}
