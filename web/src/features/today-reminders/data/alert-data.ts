import "server-only";
import { getTz } from "@core/config/tz";
import { db, notBuiltYet } from "@core/data/db";
import { refused, SIGN_IN, type Failed } from "./hg-error";

export type AlertTimes = { quietOn: boolean; quietFrom: string; quietTo: string; morningOn: boolean; morningAt: string; morningEmail: boolean };
type Row = { quiet_on: boolean; quiet_from: string; quiet_to: string; morning_on: boolean; morning_at: string; morning_email: boolean };
const HM = "HH:MM".length;

/** The member's quiet hours and morning summary, or Admin's choice until they pick. null: not switched on yet. */
export async function alertTimes(): Promise<{ times: AlertTimes | null; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { times: null, failed: false };
  const { data, error } = await sb.rpc("my_alert_times").maybeSingle();
  if (error) return { times: null, failed: !notBuiltYet(error) };
  const r = data as Row | null;
  return { failed: false, times: r && { quietOn: r.quiet_on, quietFrom: r.quiet_from.slice(0, HM), quietTo: r.quiet_to.slice(0, HM), morningOn: r.morning_on, morningAt: r.morning_at.slice(0, HM), morningEmail: r.morning_email } };
}

export async function saveAlertTimes(t: AlertTimes): Promise<{ ok: true } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("member_alert_times").upsert({
    user_id: userId, quiet_on: t.quietOn, quiet_from: t.quietFrom, quiet_to: t.quietTo, morning_on: t.morningOn, morning_at: t.morningAt, morning_email: t.morningEmail, tz: await getTz(),
  }, { onConflict: "user_id" });
  return error ? refused(error, "alert times") : { ok: true };
}

/** The alert comes back at `until`; the date itself stays where it is. */
export async function snoozeAlert(id: string, until: string): Promise<{ ok: true } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("reminder_snooze", { p_id: id, p_until: until });
  return error ? refused(error, "snooze alert") : { ok: true };
}
