import { z } from "zod";
import { GRAPH_AI_TOOLS } from "../../../core/ai/tool-registry.ts";
import { HORSE_HREF_PREFIX, HOT_PATH_BUDGET_MS } from "./lane5-limits.ts";

export const NAVIGATE = "navigate" as const;
const TEXT_MAX = 280;
const CENTS = 100;
const MIN_SHOW_IDS = 2;
const FRAC_DIGITS = 2;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;
// A number stuck to a letter ("4D", "2nd") is no amount of money.
const MONEY_RE = /(?<![\w.,])\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?!\w|[.,]\d)/;
const CTRL_RE = /[\r\n\t]/;

export function isSafeRelativeHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return false;
  if (trimmed.includes("\\") || CTRL_RE.test(trimmed)) return false;
  return true;
}

// "How do I split $900 three ways?" wants an answer. "Split $900 three ways" and "Can you remind me to..." want something done.
const QUESTION_RE = /^[\s¿¡"']*(how|what|why|when|where|which|who|should|is|are|does|do i|did|qué|que|cómo|como|cuál|cuáles|cuánto|cuándo|dónde|quién|por qué)(?=[\s',?]|$)/i;

export const hotPathSchemas = {
  open_screen: z.object({
    href: z.string().min(1).max(TEXT_MAX).refine(isSafeRelativeHref, "Same-origin relative path required."),
  }),
  check_horse_status: z.object({ horse_id: z.uuid() }),
  log_care_or_feed: z.object({ horse_id: z.uuid(), note: z.string().min(1).max(TEXT_MAX) }),
  add_reminder: z.object({ title: z.string().min(1).max(TEXT_MAX) }),
  add_expense_or_split: z.object({ amount_cents: z.number().int().positive(), label: z.string().min(1) }),
  draft_show_entry: z.object({ event_id: z.uuid(), horse_id: z.uuid() }),
  share_record_or_invite: z.object({ record_id: z.uuid() }),
  search_graph: GRAPH_AI_TOOLS.graph_read.schema,
} as const;

export type HotPathKey = keyof typeof hotPathSchemas;
export type NavigateResult = { type: typeof NAVIGATE; href: string };
export const HOT_PATH_KEYS = Object.keys(hotPathSchemas) as HotPathKey[];

export function horseHref(horseId: string): string {
  return `${HORSE_HREF_PREFIX}${horseId}`;
}

export function runHotPath(key: HotPathKey, input: unknown): NavigateResult | { type: "blocked"; reason: string } {
  const parsed = hotPathSchemas[key].safeParse(input);
  if (!parsed.success) return { type: "blocked", reason: "Hot path input failed." };
  if (key === "open_screen") {
    const href = (parsed.data as { href: string }).href.trim();
    if (!isSafeRelativeHref(href)) return { type: "blocked", reason: "Unsafe redirect blocked." };
    return { type: NAVIGATE, href };
  }
  if (key === "check_horse_status" || key === "log_care_or_feed") {
    return { type: NAVIGATE, href: horseHref((parsed.data as { horse_id: string }).horse_id) };
  }
  if (key === "add_reminder") return { type: NAVIGATE, href: "/today" };
  if (key === "add_expense_or_split") return { type: NAVIGATE, href: "/money" };
  if (key === "draft_show_entry") return { type: NAVIGATE, href: "/events" };
  if (key === "share_record_or_invite") return { type: NAVIGATE, href: "/invite" };
  return { type: NAVIGATE, href: "/search" };
}

function firstUuid(text: string): string | undefined {
  return text.match(UUID_RE)?.[0];
}

export function amountCents(utterance: string): number | null {
  const match = utterance.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, " ").match(MONEY_RE);
  if (!match) return null;
  const dollars = Number(match[1]?.replaceAll(",", ""));
  const frac = (match[2] ?? "").padEnd(FRAC_DIGITS, "0");
  const cents = dollars * CENTS + Number(frac || "0");
  return cents > 0 ? cents : null;
}

export function matchHotPath(
  utterance: string,
  horseId?: string,
  budgetMs = HOT_PATH_BUDGET_MS,
): { key: HotPathKey; result: NavigateResult } | null {
  const started = Date.now();
  const text = utterance.toLowerCase();
  const id = horseId ?? firstUuid(utterance);
  const ids = utterance.match(new RegExp(UUID_RE, "gi")) ?? [];
  const cents = amountCents(utterance);
  let hit: { key: HotPathKey; input: unknown } | null = null;
  if (text.includes("open ") && text.includes("/")) {
    hit = { key: "open_screen", input: { href: utterance.slice(utterance.indexOf("/")).trim() } };
  } else if (id && (text.includes("feed") || text.includes("care") || text.includes("log"))) {
    hit = { key: "log_care_or_feed", input: { horse_id: id, note: utterance } };
  } else if (!id && QUESTION_RE.test(text)) {
    return null;
  } else if (text.includes("remind")) {
    hit = { key: "add_reminder", input: { title: utterance } };
  } else if ((text.includes("expense") || text.includes("split")) && cents) {
    hit = { key: "add_expense_or_split", input: { amount_cents: cents, label: utterance } };
  } else if (ids.length >= MIN_SHOW_IDS && (text.includes("enter") || text.includes("show"))) {
    hit = { key: "draft_show_entry", input: { event_id: ids[0], horse_id: ids[1] } };
  } else if (id && (text.includes("share") || text.includes("invite"))) {
    hit = { key: "share_record_or_invite", input: { record_id: id } };
  } else if (id && (text.includes("search") || text.includes("graph"))) {
    hit = { key: "search_graph", input: { start_uuid: id } };
  } else if (id && (text.includes("status") || text.includes("horse") || text.includes("open"))) {
    hit = { key: "check_horse_status", input: { horse_id: id } };
  }
  if (!hit) return null;
  const result = runHotPath(hit.key, hit.input);
  if (result.type !== NAVIGATE) return null;
  if (Date.now() - started > budgetMs) return null;
  return { key: hit.key, result };
}
