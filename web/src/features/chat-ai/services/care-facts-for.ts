import "server-only";
import { livePrompt } from "@core/ai/prompts";
import { liveText } from "@core/policy/live";
import { supabaseService } from "@core/supabase/service";
import { careTopics } from "../domain/care-topics";
import { factSource } from "../domain/fact-source";

type Row = { subject_ref: string; field: string; value: string; last_confirmed_at: string; app_path: string | null; source_id: string | null };
type Page = { id: string; url_canonical: string; title: string | null };
const CHECKED_BY_ADMIN = 5; // the trust level only Admin gives: what the AI learned from a page itself never has it
const DAY = 10; // letters of a date

/** What vet schools and vet associations say about a care question, kept in the horse wiki with the page each line is from.
 *  Empty when the question is about something else. */
export async function careFactsFor(question: string, cite: (label: string, href: string) => number): Promise<string> {
  const topics = careTopics(question, await liveText("chat_care_topics"));
  const sb = topics.length ? supabaseService() : null;
  if (!sb) return "";
  const { data, error } = await sb.from("known_facts")
    .select("subject_ref, field, value, last_confirmed_at, app_path, source_id")
    .in("subject_ref", topics).eq("trust_level", CHECKED_BY_ADMIN).in("status", ["official", "corrected", "upheld", "final"]).order("subject_ref").order("field");
  if (error) console.error("care facts:", error.message);
  const rows = (data ?? []) as Row[], ids = [...new Set(rows.flatMap((f) => f.source_id ?? []))];
  // Read apart from the facts: the two are linked in two ways, so one query for both is refused.
  const pages = ids.length ? (await sb.from("web_sources").select("id, url_canonical, title").in("id", ids)).data as Page[] | null : null;
  const lines = rows.map((f) => {
    const page = pages?.find((p) => p.id === f.source_id);
    const from = factSource({ subject: f.subject_ref, url: page?.url_canonical ?? null, title: page?.title ?? null, checked: f.last_confirmed_at.slice(0, DAY), app_path: f.app_path });
    return `- ${f.subject_ref} | ${f.field.replace(/_/g, " ")}: ${f.value}${from ? ` [${cite(from.label, from.href)}]` : ""}`;
  });
  return lines.length ? livePrompt("chat.care_facts", { facts: lines.join("\n") }) : "";
}
