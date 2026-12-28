import { parseSetting } from "./parse-setting.ts";
import type { SettingKind } from "./setting-row.ts";

// Every rule the app runs on, as the rules page shows it. The database function admin_rules gives the rows.
export type RuleSource = "setting" | "switch" | "feature" | "ai" | "commerce" | "show" | "rate" | "health" | "rulebook" | "refresh" | "visibility" | "prompt";
export type RuleKind = "integer" | "number" | "boolean" | "text" | "timezone" | "json" | "longtext";
export type DeskRule = {
  source: RuleSource; rule_key: string; label: string | null; about: string | null; category: string; kind: RuleKind; value: unknown;
  min_value: number | null; max_value: number | null; max_length: number | null; nullable: boolean; unit: string | null; choices: string[];
  owner_only: boolean; money: boolean; changed_at: string | null; changed_by_name: string | null;
  /** For a money switch, the value that lets money move: on for most, off for a stop on money. Null for every other rule. */
  money_opens: boolean | null;
};
const SOURCES: readonly string[] = ["setting", "switch", "feature", "ai", "commerce", "show", "rate", "health", "rulebook", "refresh", "visibility", "prompt"];
const KEY = /^[A-Za-z0-9_.:\-/ ]{2,80}$/;

/** "setting:quiet_days" as it stands in an address or a form, or null when it isn't one. */
export function readRuleId(raw: string): { source: RuleSource; key: string } | null {
  const cut = raw.indexOf(":");
  const source = raw.slice(0, cut);
  const key = raw.slice(cut + 1);
  return cut > 0 && SOURCES.includes(source) && KEY.test(key) ? { source: source as RuleSource, key } : null;
}
export const ruleId = (r: Pick<DeskRule, "source" | "rule_key">) => `${r.source}:${r.rule_key}`;
export const ruleHref = (r: Pick<DeskRule, "source" | "rule_key">) => `/admin/settings?rule=${encodeURIComponent(ruleId(r))}`;

/** A money switch that holds money still: only the Owner's two presses let it move, so there is nothing to plan or ask for. */
export const onByPressesOnly = (r: Pick<DeskRule, "source" | "money" | "value" | "money_opens">) => r.source === "switch" && r.money && r.value !== r.money_opens;
/** A switch that stops money while it is on. Any staff person may turn it on; only the Owner lifts it. */
export const isMoneyStop = (r: Pick<DeskRule, "source" | "money" | "money_opens">) => r.source === "switch" && r.money && r.money_opens === false;

/** The name staff read. A rule without one gets its key in plain words. */
export function ruleName(r: Pick<DeskRule, "label" | "rule_key">): string {
  if (r.label) return r.label;
  const said = r.rule_key.replace(/[._-]+/g, " ").trim();
  return said.charAt(0).toUpperCase() + said.slice(1);
}

const GROUP: Partial<Record<RuleSource, (r: DeskRule) => string>> = {
  switch: (r) => (r.rule_key.startsWith("app_") ? "Apps" : r.rule_key.startsWith("guard_") ? "Build guards" : "Switches"),
};
const groupOf = (r: DeskRule) => GROUP[r.source]?.(r) ?? r.category;

/** Rules in their groups, groups and rules in a steady order. */
export function groupRules(rows: readonly DeskRule[]): [string, DeskRule[]][] {
  const groups = new Map<string, DeskRule[]>();
  for (const r of rows) groups.set(groupOf(r), [...(groups.get(groupOf(r)) ?? []), r]);
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([g, list]) => [g, list.sort((x, y) => ruleName(x).localeCompare(ruleName(y)))]);
}

/** Every typed word has to be somewhere in the rule's name, meaning, group or key. */
export function findRules(rows: readonly DeskRule[], q: string): DeskRule[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const text = [ruleName(r), r.about, groupOf(r), r.rule_key].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

const LONG = 160;
/** A value as staff read it. */
export function ruleValueWords(value: unknown, unit: string | null = null): string {
  if (value === null || value === undefined || value === "") return "Empty";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (typeof value === "number") return `${value.toLocaleString("en-US")}${unit ? ` ${unit}` : ""}`;
  const said = typeof value === "string" ? value : JSON.stringify(value);
  return said.length > LONG ? `${said.slice(0, LONG)}...` : said;
}

/** The value as text in the edit box. */
export function ruleBoxText(r: Pick<DeskRule, "value" | "kind">): string {
  if (r.value == null) return "";
  return r.kind === "json" ? JSON.stringify(r.value, null, 2) : String(r.value);
}

/** The allowed range in words, or nothing when any value fits. */
export function ruleRange(r: DeskRule): string | null {
  if (r.kind === "boolean" || r.choices.length > 0 || (r.min_value == null && r.max_value == null)) return null;
  const n = (x: number | null) => (x == null ? "any" : x.toLocaleString("en-US"));
  return `Allowed: ${n(r.min_value)} to ${n(r.max_value)}${r.unit ? ` (${r.unit})` : ""}.`;
}

/** Turns what was typed into the value to save, or a plain reason it doesn't fit. The database checks again. */
export function parseRuleValue(r: DeskRule, raw: string): { value: unknown } | { error: string } {
  if (r.choices.length > 0 && !r.choices.includes(raw.trim())) return { error: `Pick one of: ${r.choices.join(", ")}.` };
  const kind: SettingKind = r.kind === "longtext" ? "text" : r.kind;
  return parseSetting({ value_kind: kind, min_value: r.min_value, max_value: r.max_value, max_length: r.max_length, nullable: r.nullable }, raw);
}

/** An app that can never be turned off: signing in, help, safety and Admin itself. */
export const alwaysOn = (r: DeskRule) => r.source === "switch" && r.choices.length === 1 && r.choices[0] === "true";
