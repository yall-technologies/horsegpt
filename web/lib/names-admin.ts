import "server-only";
import { adminRpc } from "@/lib/directory-admin";

// One person, one page: the review list, the joins and undo (web/supabase/yalls-backend/20261223_names_8_admin.sql).
// "Same" joins two people, "different" takes a join back and is remembered. No source record is ever changed.
export type SameStatus = "open" | "same" | "different";
export type AiSays = "same" | "different" | "unsure";
export type NamePair = {
  kind: "person" | "horse"; slug_a: string; name_a: string | null; results_a: number | null; money_a: number | null;
  slug_b: string; name_b: string | null; results_b: number | null; money_b: number | null;
  reason: string; score: number; status: SameStatus; decided_by: string | null; decided_at: string | null;
  horses: number; checks: number; horse_names: string[] | null; held_back: string | null; ai_says: AiSays | null; ai_why: string | null; total: number;
};
export type NameJoin = {
  slug: string; name: string; main_slug: string; main_name: string; reason: string; horses: number; checks: number;
  changed_by: string; changed_at: string; total: number;
};
export const PAIRS_PER_PAGE = 50;

export const namePairs = (kind: string | null, status: SameStatus, page: number) =>
  adminRpc<NamePair[]>("horsegpt_entity_pairs", { p_kind: kind || null, p_status: status, p_limit: PAIRS_PER_PAGE, p_offset: page * PAIRS_PER_PAGE });
export const nameJoins = (q: string, page: number) =>
  adminRpc<NameJoin[]>("horsegpt_entity_joins", { p_q: q || null, p_limit: PAIRS_PER_PAGE, p_offset: page * PAIRS_PER_PAGE });
export const undoJoin = (actor: string, slug: string, note: string | null) =>
  adminRpc<boolean>("horsegpt_entity_join_undo", { p_slug: slug, p_actor: actor, p_note: note });
export const savePairNote = (a: string, b: string, says: AiSays, why: string) =>
  adminRpc<boolean>("horsegpt_entity_pair_ai", { p_a: a, p_b: b, p_says: says, p_why: why });
export const decideSame = (actor: string, kind: string, a: string, b: string, status: SameStatus, note: string | null) =>
  adminRpc<boolean>("horsegpt_entity_maybe_same_decide", { p_kind: kind, p_a: a, p_b: b, p_status: status, p_actor: actor, p_note: note });
