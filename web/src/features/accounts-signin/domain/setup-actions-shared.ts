import { ROLE_INFO } from "../config/setup-choices";

export const ROLE_KEYS = ROLE_INFO.map((r) => r.key);

export const clean = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

// Backend (20261216140000_horsegpt_profiles_social.sql): one row per question in horsegpt.setup_answers.
//   setup_start(p_estimated_total) -> new session; setup_answer(p_question, p_answer jsonb, p_skip, p_estimated_total)
//   -> status 'saved'|'skipped'|'already'|'capped' (capped and skipped go on the Add later list);
//   setup_finish() marks setup done. Question ids must be in horsegpt.setup_questions, so the chat's typed
//   follow-ups ride on their parent question: F1n -> F1 {name}, F3n -> F3 {town}, X2n -> X2 {name},
//   R2n -> R2 {competes_as} (setup_answer copies competes_as to accounts.competes_as).
export const FOLLOW_UPS: Record<string, [string, string]> = { F1n: ["F1", "name"], F3n: ["F3", "town"], X2n: ["X2", "name"], R2n: ["R2", "competes_as"] };
