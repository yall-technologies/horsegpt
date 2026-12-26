"use server";
import { STORE } from "@features/catalog";
import type { FormState } from "../components/reason-form";
import { checkAnswer, toldLine } from "../domain/suggestion-answer";
import { SUGGESTION_STATUSES } from "../domain/suggestion-board";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

export async function suggestionAnswerAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const read = (k: string) => String(f.get(k) ?? "").trim();
  const a = { id: read("id"), status: read("status"), answer: read("answer"), app: read("app"), sameAs: read("sameAs") };
  const bad = checkAnswer(a, SUGGESTION_STATUSES.map(([k]) => k), Object.keys(STORE));
  if (bad) return { error: bad };
  return staffSave<number>("admin_suggestion_answer",
    { p_id: a.id, p_status: a.status, p_answer: a.answer, p_app: a.app || null, p_same_as: a.sameAs || null, p_reason: r.reason },
    { path: "/admin/suggestions", done: toldLine });
}
