"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { call } from "@/lib/data/groups";
import { isUuid } from "@/lib/social-core";
import { supabaseServer } from "@core/supabase/server";
import { myMeetCard } from "@/lib/data/meet";
import { appSwitch } from "@core/switches/app-switch";
import { LOOKING_FOR, MEET_ABOUT_MAX, isState } from "@/lib/groups-core";
import type { FormState } from "../groups/actions";

// Meet: switch on/off, Interested / Pass, message a match. The 18+ rule is checked again in the database.
// While Admin has Meet turned off, joining, choosing and messaging are refused here; leaving always works.
const meetOpen = () => appSwitch("app_meet");

export async function meetSetAction(_: FormState, form: FormData): Promise<FormState> {
  const on = form.get("on") === "1";
  if (on && !(await meetOpen())) return { error: "Meet is turned off right now." };
  const about = String(form.get("about") ?? "").trim().slice(0, MEET_ABOUT_MAX);
  const state = String(form.get("state") ?? "").trim().toUpperCase().slice(0, 2);
  const looking = form.getAll("looking_for").map(String).filter((v) => LOOKING_FOR.some((l) => l.value === v)).slice(0, 3);
  if (on && looking.length === 0) return { error: "Pick at least one thing you're looking for." };
  if (state && !isState(state)) return { error: "Use the two-letter state, like UT." };
  const r = await call("meet_set", on
    ? { p_on: true, p_about: about, p_looking_for: looking, p_disciplines: String(form.get("disciplines") ?? "").trim().slice(0, 120), p_state: state }
    : { p_on: false }, "That didn't save. Try again.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/meet");
  revalidatePath("/settings");
  redirect(on || (await meetOpen()) ? "/meet" : "/settings#meet"); // with Meet closed, leaving happens in Settings
}

/** Deletes my own card and my own choices for good. Row rules keep it to mine; a card staff hid stays for their review. */
export async function meetDeleteAction(): Promise<FormState> {
  const failed = { error: "That didn't delete. Try again." };
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id;
  if (!me || !(await myMeetCard())) return failed; // no card, or staff hid it: nothing is touched
  const choices = await sb.from("meet_choices").delete().eq("chooser", me); // first, so a failed try can be tapped again
  if (choices.error) return failed;
  const card = await sb.from("meet_profiles").delete().eq("user_id", me).is("hidden_at", null).select("user_id");
  if (card.error || card.data.length === 0) return failed;
  revalidatePath("/meet");
  revalidatePath("/settings");
  return { done: true };
}

export async function meetChooseAction(form: FormData) {
  const user = String(form.get("user") ?? "");
  const choice = form.get("choice") === "interested" ? "interested" : "pass";
  let matched = false;
  if (isUuid(user) && (await meetOpen())) {
    const r = await call<string>("meet_choose", { p_user: user, p_choice: choice });
    matched = r.ok && r.data === "match";
  }
  revalidatePath("/meet");
  redirect(matched ? "/meet?show=matches&new=1" : "/meet");
}

export async function meetMessageAction(form: FormData) {
  const user = String(form.get("user") ?? "");
  if (!isUuid(user) || !(await meetOpen())) redirect("/meet?show=matches");
  const r = await call<string>("meet_message", { p_user: user });
  redirect(r.ok && isUuid(r.data) ? `/messages/${r.data}` : "/meet?show=matches&error=message");
}
