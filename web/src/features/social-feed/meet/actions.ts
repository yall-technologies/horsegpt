"use server";
import { socialLimits } from "../config/limits";
import { CAP_LOOKING_FOR, CAP_NAME } from "../config/caps";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { call } from "../groups/groups-data";
import { isUuid } from "../domain/social-core";
import { LOOKING_FOR, isState } from "../domain/groups-core";
import type { FormState } from "../groups/actions";

// Meet: switch on/off, Interested / Pass, message a match. The 18+ rule is checked again in the database.
export async function meetSetAction(_: FormState, form: FormData): Promise<FormState> {
  const on = form.get("on") === "1";
  const about = String(form.get("about") ?? "").trim().slice(0, (await socialLimits()).social_meet_about_max);
  const state = String(form.get("state") ?? "").trim().toUpperCase().slice(0, 2);
  const looking = form.getAll("looking_for").map(String).filter((v) => LOOKING_FOR.some((l) => l.value === v)).slice(0, CAP_LOOKING_FOR);
  if (on && looking.length === 0) return { error: "Pick at least one thing you're looking for." };
  if (state && !isState(state)) return { error: "Use the two-letter state, like UT." };
  // Switching off sends nulls, which keep what the member wrote for next time.
  const disciplines = String(form.get("disciplines") ?? "").trim().slice(0, CAP_NAME);
  const r = await call("meet_set", { p_on: on, p_about: on ? about : null, p_looking_for: on ? looking : null, p_disciplines: on ? disciplines : null, p_state: on ? state : null }, "That didn't save. Try again.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/meet");
  redirect("/meet");
}

export async function meetChooseAction(form: FormData) {
  const user = String(form.get("user") ?? "");
  const choice = form.get("choice") === "interested" ? "interested" : "pass";
  let matched = false;
  if (isUuid(user)) {
    const r = await call<string>("meet_choose", { p_user: user, p_choice: choice });
    matched = r.ok && r.data === "match";
  }
  revalidatePath("/meet");
  redirect(matched ? "/meet?show=matches&new=1" : "/meet");
}

export async function meetMessageAction(form: FormData) {
  const user = String(form.get("user") ?? "");
  if (!isUuid(user)) redirect("/meet?show=matches");
  const r = await call<string>("meet_message", { p_user: user });
  redirect(r.ok && isUuid(r.data) ? `/messages/${r.data}` : "/meet?show=matches&error=message");
}
