import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { assertNoBetting, scorePick } from "../domain/fan-picks";

type CardRow = { id: string; race_label: string; pick_label: string; points: number; bet_kind: "none"; status: "open" | "scored" };

export async function loadPostTime() {
  const me = await getMe();
  const sb = await supabaseServer();
  const cards = await loadRows<CardRow>(
    sb.from("lane2_post_cards").select("id,race_label,pick_label,points,bet_kind,status").order("id", { ascending: false }),
  );
  const pick = cards.rows[0] ?? null;
  const safe = pick ? assertNoBetting({ raceLabel: pick.race_label, pickLabel: pick.pick_label, points: pick.points, betKind: pick.bet_kind }) : true;
  const scored = pick ? scorePick(pick.pick_label, pick.status === "scored" ? pick.pick_label : "", pick.points) : 0;
  return { me, pick, cards: cards.rows, bettingClosed: safe, scored, failed: cards.state === "error" };
}
