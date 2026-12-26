"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { saveUnits as saveEachUnit } from "@/lib/data/riding";
import { METRIC_UNITS, US_UNITS } from "@/lib/units";
import { UNITS_COOKIE, isUnits, unitsLabel } from "@/lib/units-system";
import { saveUnits } from "../data/units";
import { LONGEST, str, type ToolResult } from "../domain/form";

const YEAR = { days: 365, hours: 24, minutes: 60, seconds: 60 };

/** US or metric for the whole app: the one switch, and the weight, height, distance and temperature choices the barn screens read. */
export async function setUnitsAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const units = str(f, "units", LONGEST.short);
  if (!isUnits(units)) return { ok: false, message: "Pick US or metric." };
  const [one, each] = await Promise.all([saveUnits(units), saveEachUnit(units === "metric" ? METRIC_UNITS : US_UNITS)]);
  // The cookie is set either way, so this phone shows the choice at once.
  (await cookies()).set(UNITS_COOKIE, units, { path: "/", maxAge: YEAR.days * YEAR.hours * YEAR.minutes * YEAR.seconds, sameSite: "lax" });
  revalidatePath("/", "layout");
  const bad = !one.ok ? one : !each.ok ? each : null;
  if (bad) return { ok: false, message: `Shown in ${unitsLabel(units)} on this device, but it didn't save to your account: ${bad.error}` };
  return { ok: true, message: `Units set to ${unitsLabel(units)}.` };
}
