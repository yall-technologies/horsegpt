import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { answer } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import type { Rules } from "./rules";
import { myFollowed, timelineSources } from "./home-read";
import { mergeTimeline, type TimelineLine } from "../domain/timeline";
import { briefLine, briefLines, citesOk } from "../domain/brief";
import { LIST, TIME } from "../config/limits";

// W49: today's brief for the signed-in member. Written once a day through the one AI connector and kept; when the
// AI is down or its text cites a line that doesn't exist, the plain list of new results shows instead.
export type Brief = { state: "none" | "quiet" | "ai" | "plain"; body: string | null; lines: TimelineLine[]; date: string };
const SECONDS_PER_HOUR = 3600;

export async function myBrief(rules: Rules): Promise<Brief> {
  const today = new Date().toISOString().slice(0, "yyyy-mm-dd".length);
  const uid = (await getMe())?.userId;
  const followed = uid ? await myFollowed() : [];
  if (!uid || !followed.length) return { state: "none", body: null, lines: [], date: today };
  const max = rules.setting("results_brief_lines") ?? 0;
  const since = new Date(Date.now() - (rules.setting("results_brief_hours") ?? 0) * SECONDS_PER_HOUR * TIME.millis).toISOString();
  const tl = await timelineSources(max, followed);
  const lines = briefLines(mergeTimeline(tl.lists, max), since, max);
  if (!lines.length) return { state: "quiet", body: null, lines, date: today };
  const sb = await supabaseServer();
  const kept = await sb.from("result_briefs").select("body").eq("member_id", uid).eq("kind", "daily").eq("for_date", today).maybeSingle();
  if (kept.data) return { state: "ai", body: (kept.data as { body: string }).body, lines, date: today };
  try {
    const system = await livePrompt("results.brief", { max_sentences: String(LIST.briefSentences) });
    const r = await answer({ system, messages: [{ role: "user", content: lines.map((l, i) => briefLine(l, i + 1)).join("\n") }], tools: {}, route: "fast", usage: { userId: uid } });
    const text = r.text.trim();
    if (!citesOk(text, lines.length)) return { state: "plain", body: null, lines, date: today };
    await supabaseService()?.from("result_briefs").upsert(
      { member_id: uid, kind: "daily", for_date: today, body: text.slice(0, LIST.briefChars), sources: lines.map((l) => l.key) },
      { onConflict: "member_id,kind,for_date", ignoreDuplicates: true });
    return { state: "ai", body: text, lines, date: today };
  } catch {
    return { state: "plain", body: null, lines, date: today };
  }
}
