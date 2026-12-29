import "server-only";
import { extractJson, type UsageCtx, type WebHit } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseService } from "@core/supabase/service";
import { EVENT_KINDS } from "@/lib/events-core";
import { must } from "../data/service";
import { eventPages, findRows, pagesPrompt } from "../domain/web-finds";

/** Reads searched web pages for coming events and keeps them for staff. Members see nothing until staff add one. */
export async function keepFinds(hits: WebHit[], by: "chat" | "job", usage?: UsageCtx): Promise<number> {
  const svc = supabaseService(), today = new Date().toISOString().slice(0, "2027-01-01".length);
  const pages = eventPages(hits, today);
  if (!svc || !pages.length) return 0;
  const { output } = await extractJson({
    job: "search", system: await livePrompt("events.extract_finds", { today, kinds: EVENT_KINDS.join(", ") }), prompt: pagesPrompt(pages), usage,
    parse: (t) => { const o = parseJsonObject(t); return o && Array.isArray(o.events) ? o : null; },
  });
  const rows = findRows((output as { events: unknown }).events, pages);
  return rows.length ? must<number>(svc.rpc("event_finds_save", { p_rows: rows, p_by: by })) : 0;
}
