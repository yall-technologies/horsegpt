import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { WatchPageRow } from "../domain/watch-words";
import type {
  RulebookChangeRow, RulebookLinkRow, RulebookOrgRow, RulebookRuleRow, RulebookSettingRow,
} from "../domain/rulebook-rows";

export async function listRulebookOrgs() {
  const sb = await supabaseServer();
  return loadRows<RulebookOrgRow>(
    sb.from("rulebook_orgs").select("id, kind, name, abbrev, website, status, origin").order("name", { ascending: true }),
  );
}

export async function listRulebookLinks() {
  const sb = await supabaseServer();
  return loadRows<RulebookLinkRow>(
    sb.from("rulebook_links").select("id, subject_name, subject_kind, rel, object_name, score, method, status, season")
      .order("created_at", { ascending: true }),
  );
}

export async function listRulebookChanges() {
  const sb = await supabaseServer();
  return loadRows<RulebookChangeRow>(
    sb.from("rulebook_changes").select("id, kind, url, detail, seen_at, reviewed_at").order("seen_at", { ascending: false }),
  );
}

export async function listWatchPages() {
  const sb = await supabaseServer();
  return loadRows<WatchPageRow>(
    sb.from("rulebook_watch_pages").select("id, url, last_status, last_checked, last_changed").eq("active", true).order("url", { ascending: true }),
  );
}

export async function listRulebookSettings() {
  const sb = await supabaseServer();
  return loadRows<RulebookSettingRow>(
    sb.from("rulebook_settings").select("id, key, value, note").order("key", { ascending: true }),
  );
}

export async function listRulebookRules() {
  const sb = await supabaseServer();
  return loadRows<RulebookRuleRow>(
    sb.from("rulebook_rules").select("id, rule_kind, title, season_label, amount_text, source_url, version")
      .is("valid_to", null).order("title", { ascending: true }),
  );
}
