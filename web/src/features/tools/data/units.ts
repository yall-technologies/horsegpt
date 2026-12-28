import "server-only";
import { cookies } from "next/headers";
import { UNITS_COOKIE, isUnits, type Units } from "@/lib/units-system";
import { db, savedError, type Saved } from "@core/data/db";
import { loadToolsRules } from "../services/load-tools-rules";
import { SIGN_IN } from "./shared";

// The member's US or metric choice.
/** The cookie first (instant), then the saved choice, then the Admin default. */
export async function getUnits(): Promise<Units> {
  const c = (await cookies()).get(UNITS_COOKIE)?.value;
  if (isUnits(c)) return c;
  return (await getSavedUnits()) ?? (await loadToolsRules()).defaultUnits;
}
async function getSavedUnits(): Promise<Units | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.rpc("units_saved");
  return !error && isUnits(data) ? data : null;
}
export async function saveUnits(units: Units): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("settings_set", { p: { units } });
  if (error) return savedError(error, "saveUnits");
  return { ok: true, id: units };
}
