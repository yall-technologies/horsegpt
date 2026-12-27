import type { EntryRule } from "./papers";

// The staff form for one state's rule. Names match the database columns; the limits match its checks.
type RuleField = { name: string; from: Exclude<keyof EntryRule, "state" | "checkedOn">; label: string; kind: "days" | "line" | "words"; required?: boolean; max: number };
export const RULE_MAX = 300;
const COGGINS_DAYS_MAX = 800, CERTIFICATE_DAYS_MAX = 400, SOURCE_MAX = 160, URL_MAX = 400;
export const RULE_FIELDS: readonly RuleField[] = [
  { name: "coggins_days", from: "cogginsDays", label: "Coggins good for, in days (leave empty if the page doesn't say)", kind: "days", max: COGGINS_DAYS_MAX },
  { name: "coggins_words", from: "cogginsWords", label: "Coggins rule in plain words", kind: "words", required: true, max: RULE_MAX },
  { name: "foal_words", from: "foalWords", label: "Foals (optional)", kind: "words", max: RULE_MAX },
  { name: "certificate_days", from: "certificateDays", label: "Health certificate good for, in days (leave empty if the page doesn't say)", kind: "days", max: CERTIFICATE_DAYS_MAX },
  { name: "certificate_words", from: "certificateWords", label: "Health certificate rule in plain words", kind: "words", required: true, max: RULE_MAX },
  { name: "permit_words", from: "permitWords", label: "Permit (optional)", kind: "words", max: RULE_MAX },
  { name: "other_words", from: "otherWords", label: "Anything else (optional)", kind: "words", max: RULE_MAX },
  { name: "source_name", from: "sourceName", label: "Name of the official page", kind: "line", required: true, max: SOURCE_MAX },
  { name: "source_url", from: "sourceUrl", label: "Address of the official page", kind: "line", required: true, max: URL_MAX },
];
