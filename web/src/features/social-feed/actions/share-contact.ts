"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { logContactConsent } from "@features/crm/server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { SHARE_WORDS } from "../domain/share-words";
import { field, STALE, told } from "../data/form";

const refresh = () => { revalidatePath("/profiles", "layout"); revalidatePath("/safety/who-has-me"); };

/** Shares my name, cell and email with a page I follow, or takes them back. Taking back always works. */
export async function shareContact(_: ActionResult, form: FormData): Promise<ActionResult> {
  const page = field(form, "page"), on = field(form, "on") === "1";
  const me = await getMe();
  if (!me || !isUuid(page)) return STALE;
  if (on && !(await readLiveFlag("social_contacts"))) return { ok: false, message: "Sharing contact is switched off right now." };
  if (on && !(await logContactConsent({ member: me.userId, business: page, texts: form.get("texts") === "on", emails: form.get("emails") === "on", words: SHARE_WORDS }))) {
    return { ok: false, message: "We couldn't record your yes, so nothing was shared. Try again." };
  }
  return told(await send("follow_contact_set", { p_page: page, p_on: on }), on ? "Shared. You can take it back here any time." : "Taken back. They can't see your contact any more.", refresh);
}
