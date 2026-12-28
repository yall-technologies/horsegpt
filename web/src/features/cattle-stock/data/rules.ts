import "server-only";
import { liveNumbers, liveText } from "@core/policy/live";
import { PERCENT } from "../config/limits";
import type { ListKey, OwnWord } from "../domain/types";
import { adminStatuses, options, splitWords } from "../domain/words";
import { readRows } from "./call";

// The numbers and lists Admin set, with the member's own words added to the lists.
export type StockLists = Record<ListKey, string[]>;
export async function stockNumbers() {
  const n = await liveNumbers(["stock_max_runs", "stock_rest_after_days", "stock_near_percent", "stock_care_soon_days", "stock_births_soon_days", "stock_event_days", "stock_batch_max", "stock_import_max", "stock_own_list_max", "stock_target_weight"]);
  return { ...n, rest: { restAfter: n.stock_rest_after_days, nearShare: n.stock_near_percent / PERCENT } };
}
export const ownWords = () => readRows<OwnWord>("stock_words", (sb, a, b) => sb.from("stock_words").select("id,list,word,acts_as").order("word").order("id").range(a, b));
/** Every status word that isn't built in: Admin's and the member's own, each with what it acts like. */
export const statusWords = async (): Promise<OwnWord[]> => { const [own, raw] = await Promise.all([ownWords(), liveText("stock_statuses")]); return [...adminStatuses(raw), ...own.rows]; };
/** The status words that mean sold, whatever they are called. */
export const soldWords = async (): Promise<string[]> => ["Sold", ...(await statusWords()).filter((w) => w.acts_as === "sold").map((w) => w.word)];
export async function stockLists(): Promise<{ lists: StockLists; own: OwnWord[] }> {
  const [own, kind, use, status, sex, care, cost] = await Promise.all([ownWords(), liveText("stock_kinds"), liveText("stock_uses"), liveText("stock_statuses"), liveText("stock_sexes"), liveText("stock_care_kinds"), liveText("stock_cost_kinds")]);
  const raw = { kind, use, status, sex, care, cost };
  return { own: own.rows, lists: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, options(k === "status" ? adminStatuses(v).map((s) => s.word) : splitWords(v), own.rows, k as ListKey)])) as StockLists };
}
