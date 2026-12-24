"use server";
import { cookies } from "next/headers";
import { asInviteCode, INVITE_COOKIE, inviteToKeep } from "../domain/kept-invite";
import { attributionRules } from "../services/attribution-rules";
import { inviteWorks } from "../services/invite-works";

const SECONDS_A_DAY = 86_400;

/** Keeps a working invite on this device for the number of days set in Admin. */
export async function rememberInvite(raw: string): Promise<void> {
  const opened = asInviteCode(raw);
  const rules = await attributionRules();
  if (!opened || !rules || !(await inviteWorks(opened))) return;
  const jar = await cookies();
  const kept = asInviteCode(jar.get(INVITE_COOKIE)?.value);
  if (kept === opened) return; // the days count from the first time it was opened
  const keep = inviteToKeep(kept, kept !== null && (await inviteWorks(kept)), opened, rules.touch);
  if (keep === kept) return;
  jar.set(INVITE_COOKIE, keep, { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: rules.days * SECONDS_A_DAY });
}
