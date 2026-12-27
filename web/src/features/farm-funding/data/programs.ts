import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Answers, Program } from "../domain/program";

type Row = {
  id: string; program_key: string; name: string; agency: string; kind: Program["kind"]; who: Program["who"]; states: string[]; summary: string; pays: string | null; max_cents: number | null; link: string; source_url: string; checked_on: string | null;
  questions: Program["questions"]; papers: Program["papers"]; due_words: string | null; due_on: string | null; due_month: number | null; due_day: number | null; after_loss: boolean; loss_kinds: string[]; sort_order: number; active: boolean;
};
const COLUMNS = "id,program_key,name,agency,kind,who,states,summary,pays,max_cents,link,source_url,checked_on,questions,papers,due_words,due_on,due_month,due_day,after_loss,loss_kinds,sort_order,active";
const program = (r: Row): Program => ({
  id: r.id, key: r.program_key, name: r.name, agency: r.agency, kind: r.kind, who: r.who, states: r.states, summary: r.summary, pays: r.pays, maxCents: r.max_cents, link: r.link, sourceUrl: r.source_url, checkedOn: r.checked_on,
  questions: r.questions, papers: r.papers, dueWords: r.due_words, dueOn: r.due_on, dueMonth: r.due_month, dueDay: r.due_day, afterLoss: r.after_loss, lossKinds: r.loss_kinds, sort: r.sort_order, active: r.active,
});

/** Every program on the list. hidden: also the ones switched off, which only an admin's sign-in is given. */
export async function programs(hidden = false): Promise<Loaded<Program>> {
  const { sb } = await db();
  const all = sb.from("fund_programs").select(COLUMNS).order("sort_order").order("name");
  const r = await loadRows<Row>(hidden ? all : all.eq("active", true));
  return { state: r.state, rows: r.rows.map(program) };
}
/** Programs Admin has switched off that are still on a loss this person handles. */
export async function keptPrograms(): Promise<Loaded<Program>> {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.rpc("fund_programs_kept").select(COLUMNS));
  return { state: r.state, rows: r.rows.map(program) };
}
/** The member's own answers, by program. */
export async function myAnswers(): Promise<{ failed: boolean; of: Map<string, Answers> }> {
  const { sb, userId } = await db();
  if (!userId) return { failed: false, of: new Map() };
  const r = await loadRows<{ program_id: string; answers: Answers }>(sb.from("fund_checks").select("program_id,answers").eq("user_id", userId));
  return { failed: r.state !== "ok", of: new Map(r.rows.map((x) => [x.program_id, x.answers])) };
}
