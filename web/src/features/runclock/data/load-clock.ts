import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { formatRun, splitDelta } from "../domain/practice-clock";

type ClockRow = { id: string; horse_uuid: string | null; practice_ms: number; split_ms: number | null };

export async function loadClock() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const rows = await loadRows<ClockRow>(
    sb.from("lane2_run_clocks").select("id,horse_uuid,practice_ms,split_ms").eq("status", "saved").order("id", { ascending: false }).limit(1),
  );
  const last = rows.rows[0] ?? null;
  return {
    me, horse, horseName: horse ? callName(horse) : "Horse", last,
    practice: last ? formatRun(last.practice_ms) : null,
    split: last?.split_ms != null ? formatRun(last.split_ms) : null,
    remainder: last?.split_ms != null ? formatRun(splitDelta(last.practice_ms, last.split_ms)) : null,
    failed: rows.state === "error",
  };
}
