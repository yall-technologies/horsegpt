import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { Attachment } from "../domain/attachment";

// Reads for page channel extras: questions on the updates on screen, what a follow QR opens, the team's suggestion
// list, the page directory and kept translations of public updates.
export type PageQuestion = { id: string; message_id: string; question: string; choices: string[] | null; closed: boolean; team: boolean;
  answered: number; counts: number[] | null; mine: { choice: number | null; answer: string | null } | null; answers: { name: string; answer: string }[] | null };
export type Suggestion = { id: string; from_name: string; body: string | null; pieces: Attachment[]; status: "pending" | "posted" | "declined"; created_at: string };
export type DirectoryPage = { page_id: string; name: string; kind: string; slug: string | null; followers: number; following: boolean };

export async function pagePlusReads(what: { questions?: string[]; qr?: string; suggestions?: string; directory?: { kind: string | null; q: string | null }; translations?: { ids: string[]; lang: string } }) {
  const sb = await supabaseServer();
  const [q, o, s, d, t] = await Promise.all([
    what.questions?.length ? sb.rpc("page_questions_for", { p_ids: what.questions }) : null,
    what.qr ? loadRows<{ page_id: string; name: string; slug: string | null; following: boolean }>(sb.rpc("page_qr_open", { p_token: what.qr })) : null,
    what.suggestions ? loadRows<Suggestion>(sb.rpc("page_suggestions_list", { p_page: what.suggestions })) : null,
    what.directory ? loadRows<DirectoryPage>(sb.rpc("page_directory", { p_kind: what.directory.kind, p_q: what.directory.q })) : null,
    what.translations?.ids.length ? loadRows<{ message_id: string; body: string }>(sb.rpc("page_translations_get", { p_ids: what.translations.ids, p_lang: what.translations.lang })) : null,
  ]);
  const qs = (Array.isArray(q?.data) ? q.data : []) as PageQuestion[];
  return {
    questions: new Map(qs.map((x) => [x.message_id, x])),
    qr: o?.rows[0] ?? null,
    suggestions: s?.rows ?? [],
    directory: d?.rows ?? null,
    translations: new Map((t?.rows ?? []).map((x) => [x.message_id, x.body])),
  };
}
