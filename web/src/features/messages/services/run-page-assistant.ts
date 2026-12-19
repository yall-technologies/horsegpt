import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseService } from "@core/supabase/service";
import { parseHelpWrite } from "../domain/ai-chat";

// The messages job's page assistant: each waiting customer (horsegpt.dm_assistant_pending) gets one answer from the
// page's own public info through the AI connector, posted from the page and marked as AI (dm_assistant_post).
// Usage is logged as counts against the page owner's account; nothing else is kept.
type Pending = { thread_id: string; page_name: string; page_kind: string | null; page_about: string | null; page_place: string | null;
  page_website: string | null; replies: { title: string; body: string }[]; recent: string[] | null };

export async function runPageAssistant(): Promise<number> {
  const svc = supabaseService();
  if (!svc) return 0;
  const { data, error } = await svc.rpc("dm_assistant_pending", {});
  if (error || !Array.isArray(data) || data.length === 0) return 0;
  const system = await livePrompt("messages.page_assistant", {});
  let n = 0;
  for (const p of data as Pending[]) {
    try {
      const prompt = JSON.stringify({ page: { name: p.page_name, kind: p.page_kind, about: p.page_about, place: p.page_place, website: p.page_website, saved_answers: p.replies }, customer: p.recent ?? [] });
      const { output } = await extractJson({ system, prompt, parse: (t) => parseHelpWrite(parseJsonObject(t)) });
      if (typeof output === "string" && !(await svc.rpc("dm_assistant_post", { p_thread: p.thread_id, p_body: output })).error) n += 1;
    } catch {
      // One page's failure never stops the others; the customer still waits for a person.
    }
  }
  return n;
}
