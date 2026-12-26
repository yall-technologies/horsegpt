export type RulebookOrgRow = {
  id: string; kind: string; name: string; abbrev: string | null; website: string | null;
  status: string; origin: string;
};
export type RulebookLinkRow = {
  id: string; subject_name: string; subject_kind: string; rel: string; object_name: string;
  score: number; method: string; status: string; season: string;
};
export type RulebookChangeRow = {
  id: string; kind: string; url: string | null; detail: string; seen_at: string;
  reviewed_at: string | null;
};
export type RulebookSettingRow = { id: string; key: string; value: string; note: string };
export type RulebookRuleRow = {
  id: string; rule_kind: string; title: string; season_label: string | null;
  amount_text: string | null; detail: string | null; source_url: string | null; version: number;
};
