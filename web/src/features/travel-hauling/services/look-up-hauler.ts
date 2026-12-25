import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { AuthorityRow, CompanyRow } from "../domain/hauler-record";

const HOST = "https://data.transportation.gov/resource/";
const WAIT_MS = 10_000;
const LIST_ID = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

async function rows<T>(list: unknown, field: string, usdot: string): Promise<T[] | null> {
  if (typeof list !== "string" || !LIST_ID.test(list)) return null;
  try {
    const res = await fetch(`${HOST}${list}.json?${new URLSearchParams({ [field]: usdot })}`, { signal: AbortSignal.timeout(WAIT_MS), cache: "no-store" });
    const body: unknown = res.ok ? await res.json() : null;
    return Array.isArray(body) ? (body as T[]) : null;
  } catch { return null; }
}

export type HaulerLookUp = { state: "found"; company: CompanyRow; permissions: AuthorityRow[] } | { state: "none" } | { state: "unreachable" };

/** Reads one USDOT number from the federal carrier lists (free, no key). Which lists is an Admin setting: the government moved them in 2026. */
export async function lookUpHauler(usdot: string): Promise<HaulerLookUp> {
  const sb = supabaseService();
  if (!sb) return { state: "unreachable" };
  const { data } = await sb.from("system_settings").select("key, value").in("key", ["hauler_company_list", "hauler_permission_list"]);
  const list = new Map((data ?? []).map((s) => [s.key as string, s.value as unknown]));
  const [company, permissions] = await Promise.all([
    rows<CompanyRow>(list.get("hauler_company_list"), "dot_number", usdot), rows<AuthorityRow>(list.get("hauler_permission_list"), "usdot_number", usdot)]);
  if (!company || !permissions) return { state: "unreachable" };
  return company[0] ? { state: "found", company: company[0], permissions } : { state: "none" };
}
