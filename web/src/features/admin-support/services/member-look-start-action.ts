"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { CONSENT_MAX, CONSENT_MIN } from "../domain/member-look-words";
import { isAdminNow, memberIdByNo } from "../server/admin";
import { lookMinutes } from "../server/member-look";
import { staffSave } from "./staff-save";

export async function memberLookStartAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const no = String(f.get("member_no") ?? "").trim().replace(/^#/, "");
  const consent = String(f.get("reason") ?? "").trim().slice(0, CONSENT_MAX);
  if (!/^\d{1,12}$/.test(no)) return { error: "Type the member's number, like 12." };
  if (consent.length < CONSENT_MIN) return { error: `Write what they said yes to, at least ${CONSENT_MIN} letters.` };
  const [member, minutes] = await Promise.all([memberIdByNo(Number(no)), lookMinutes()]);
  if (!member) return { error: `No member has number #${no}.` };
  if (minutes == null) return { error: "We couldn't read how long a look lasts, so nothing started. Try again." };
  const sb = await supabaseServer();
  const adult = await sb.rpc("is_adult_account", { p_user: member });
  if (adult.error) return { error: "We couldn't check the account, so nothing started. Try again." };
  if (adult.data !== true) return { error: "Only an active adult's account can be looked at." };
  let session = "";
  const started = await staffSave<{ session_id: string }[]>("admin_impersonation_start",
    { p_member: member, p_consent_note: consent, p_minutes: minutes },
    { path: "/admin/view-as", done: (rows) => { session = rows[0]?.session_id ?? ""; return ""; } });
  if (started.error) return { error: `${started.error} You can't look at your own account or another staff member's.` };
  if (!session) return { error: "The look didn't start. Try again." };
  redirect(`/admin/view-as?look=${session}`);
}
