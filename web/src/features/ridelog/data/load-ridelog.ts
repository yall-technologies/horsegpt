import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { drillsForHorse, weekMinutes } from "../domain/drill-log";

type LogRow = { horse_uuid: string; drill_label: string; minutes: number };

export async function loadRideLog() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const logs = await loadRows<LogRow>(
    sb.from("lane2_ride_logs").select("horse_uuid,drill_label,minutes").eq("status", "logged"),
  );
  const rows = logs.rows.map((row) => ({ horseUuid: row.horse_uuid, drillLabel: row.drill_label, minutes: row.minutes }));
  const mine = horse ? drillsForHorse(rows, horse.id) : rows;
  const ridden = horse ? (await sb.rpc("lane2_active_edge", { p_horse: horse.id, p_relation: "ridden_by" })).data : null;
  return {
    me, horse, horseName: horse ? callName(horse) : "Horse",
    minutes: weekMinutes(mine), drills: mine, riddenBy: typeof ridden === "string" ? ridden : null,
    failed: logs.state === "error",
  };
}
