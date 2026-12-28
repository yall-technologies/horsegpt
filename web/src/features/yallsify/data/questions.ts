import "server-only";
import { ask } from "@core/desk/call";

export type SiteQuestion = { id: string; site_id: string; who: string; question: string; created_at: string };

/** Questions members sent from a page's websites, newest first. */
export async function siteQuestions(page: string, site?: string) {
  const all = await ask<SiteQuestion>("site_questions", { p_page: page });
  return { ...all, rows: all.rows.filter((q) => !site || q.site_id === site) };
}
