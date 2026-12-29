import "server-only";
import { db, loaded } from "@core/data/db";
import type { PlaceRow, Splits } from "../domain/rule-text";
import type { TemplateClass } from "../domain/admin-template";

export type AdminRule = {
  id: string; key: string; name: string; association: string | null; source_url: string | null; read_on: string | null; note: string | null;
  divisions: number | null; gaps: number[]; division_splits: Splits; places: PlaceRow[];
  payback_pct: number | null; max_office_pct: number | null; big_added_cents: number | string | null; big_max_office_pct: number | null; flyer_office_pct: number | null;
  added_split: string; unfilled: string; prize_tie: string; active: boolean;
};
export type AdminTemplate = { id: string; name: string; about: string | null; classes: TemplateClass[]; active: boolean; sort: number; updated_at: string };

export async function adminRules() {
  const { sb } = await db();
  const { data, error } = await sb.from("payout_rules")
    .select("id,key,name,association,source_url,read_on,note,divisions,gaps,division_splits,places,payback_pct,max_office_pct,big_added_cents,big_max_office_pct,flyer_office_pct,added_split,unfilled,prize_tie,active")
    .order("sort").order("name");
  return loaded(data as AdminRule[] | null, error, "payout_rules");
}
export async function adminTemplates() {
  const { sb } = await db();
  const { data, error } = await sb.from("event_templates").select("id,name,about,classes,active,sort,updated_at").order("sort").order("name");
  return loaded(data as AdminTemplate[] | null, error, "event_templates");
}
