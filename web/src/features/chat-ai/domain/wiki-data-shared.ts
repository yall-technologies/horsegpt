import "server-only";
import { isMissing } from "@core/data/safe";

// Horse wiki (Kinnon 2026-12-16: "like our own horse wiki"). Browse every saved fact by horse, rider and event,
// see its source and date, vote, and suggest a correction. Backend: migration 20261217100000_horsegpt_horse_wiki_browse.sql
// (wiki_subjects, wiki_stats, wiki_subject, wiki_vote, wiki_challenge, admin_wiki_queue) and admin_fact_resolve from
// 20261216160000_horsegpt_research_memory.sql. A vote never changes a fact; a suggestion only reaches the admin queue.

export type Loaded<T> = { state: "ok"; data: T } | { state: "missing" | "error"; data: T };

export type Done = { ok: true } | { ok: false; error: string };


type PgError = { code?: string; message?: string } | null;

export const state = (e: PgError) => (isMissing(e) ? "missing" : "error") as "missing" | "error";

export function failMsg(e: PgError, what: string): string {
  if (isMissing(e)) return `${what} isn't switched on yet. Nothing was lost.`;
  const hg = /^HG_[A-Z_]+: (.+)$/.exec(e?.message ?? "")?.[1];
  return hg ? hg.charAt(0).toUpperCase() + hg.slice(1) + "." : `${what} didn't go through. Check your signal and try again.`;
}
