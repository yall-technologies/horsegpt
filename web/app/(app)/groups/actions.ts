"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { call } from "@/lib/data/groups";
import { supabaseServer } from "@core/supabase/server";
import { REPORT_REASONS } from "@features/trust-safety";
import { isUuid } from "@/lib/social-core";
import {
  GROUP_ABOUT_MAX, GROUP_MESSAGE_MAX, GROUP_NAME_MAX, GROUP_POST_MAX, isGroupKind, isHttpsUrl, isJoinRule, isSlug, isState,
} from "@/lib/groups-core";

// Server actions for groups: start, join, members, posts, chat, ride cards, and Report (all Wave 5 kinds).
export type FormState = { error?: string; done?: boolean; text?: string; note?: string };

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const back = (slug: string, extra = "") => (isSlug(slug) ? `/groups/${slug}${extra}` : "/groups");

// The boxes that start a group and change one, checked the same way for both.
function groupDetails(form: FormData): { error: string } | { fields: Record<string, string | null> } {
  const name = str(form, "name", GROUP_NAME_MAX);
  const joinRule = str(form, "join_rule");
  const donate = str(form, "donate_url", 300);
  const state = str(form, "state", 2).toUpperCase();
  if (name.length < 2) return { error: "Give the group a name (at least 2 letters)." };
  if (!isJoinRule(joinRule)) return { error: "Pick how people join." };
  if (donate && !isHttpsUrl(donate)) return { error: "The donation link must start with https:// and be your own page." };
  if (state && !isState(state)) return { error: "Use the two-letter state, like UT." };
  return { fields: {
    p_name: name, p_about: str(form, "about", GROUP_ABOUT_MAX) || null, p_join_rule: joinRule,
    p_visibility: form.get("hidden") === "on" ? "hidden" : "members", p_city: str(form, "city", 80) || null, p_state: state || null, p_donate_url: donate || null,
  } };
}

export async function createGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const d = groupDetails(form);
  const kind = str(form, "kind");
  const animal = str(form, "animal");
  if ("error" in d) return d;
  if (!isGroupKind(kind)) return { error: "Pick what kind of group this is." };
  if (kind === "ownership" && !isUuid(animal)) return { error: "Pick the horse this owners group is for." };
  const r = await call<{ id: string; slug: string }[]>("group_create", { ...d.fields, p_kind: kind, p_animal: kind === "ownership" ? animal : null },
    "The group wasn't made. Check your signal and try again.");
  if (!r.ok) return { error: r.error };
  const slug = r.data?.[0]?.slug;
  revalidatePath("/groups");
  redirect(slug ? `/groups/${slug}` : "/groups");
}

export async function updateGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const id = str(form, "group");
  const d = groupDetails(form);
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  if ("error" in d) return d;
  const r = await call("group_update", { p_group: id, ...d.fields }, "That didn't save. Check your signal and try again.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/groups", "layout");
  return { done: true, note: "Saved." };
}

export async function joinGroupAction(form: FormData) {
  const id = str(form, "group");
  const slug = str(form, "slug");
  if (isUuid(id)) await call("group_join", { p_group: id, p_note: str(form, "note", 300) || null });
  revalidatePath("/groups", "layout");
  redirect(back(slug));
}

export async function leaveGroupAction(form: FormData) {
  const id = str(form, "group");
  if (isUuid(id)) await call("group_leave", { p_group: id });
  revalidatePath("/groups", "layout");
  redirect("/groups");
}

export async function deleteGroupAction(form: FormData) {
  const id = str(form, "group");
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from("groups").delete().eq("id", id);
  }
  revalidatePath("/groups", "layout");
  redirect("/groups");
}

export async function answerRequestAction(form: FormData) {
  const id = str(form, "group");
  const user = str(form, "user");
  const slug = str(form, "slug");
  if (isUuid(id) && isUuid(user)) await call("group_answer_request", { p_group: id, p_user: user, p_accept: form.get("accept") === "1" });
  revalidatePath(back(slug));
  redirect(back(slug, "?show=members"));
}

export async function setMemberAction(form: FormData) {
  const id = str(form, "group");
  const user = str(form, "user");
  const slug = str(form, "slug");
  const action = str(form, "action");
  if (isUuid(id) && isUuid(user) && ["remove", "admin", "member"].includes(action)) {
    await call("group_set_member", { p_group: id, p_user: user, p_action: action });
  }
  revalidatePath(back(slug));
  redirect(back(slug, "?show=members"));
}

export async function inviteAction(_: FormState, form: FormData): Promise<FormState> {
  const id = str(form, "group");
  const handle = str(form, "person_handle", 40).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  if (!handle) return { error: "Search for the person by name and tap them." };
  const sb = await supabaseServer();
  const { data: no } = await sb.rpc("member_no_by_handle", { p_handle: handle });
  if (no == null) return { error: "We couldn't find that person. Search for them by name again." };
  const r = await call("group_invite", { p_group: id, p_member_no: Number(no) }, "The invite didn't send. Try again.");
  if (!r.ok) return { error: r.error };
  revalidatePath(back(str(form, "slug")));
  return { done: true, note: "Invite sent. They'll see it in their notifications." };
}

export async function inviteOwnersAction(_: FormState, form: FormData): Promise<FormState> {
  const id = str(form, "group");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const r = await call<number>("group_invite_owners", { p_group: id });
  if (!r.ok) return { error: r.error };
  revalidatePath(back(str(form, "slug")));
  const n = Number(r.data ?? 0);
  return { done: true, note: n ? `Invited ${n} ${n === 1 ? "owner" : "owners"} on file.` : "Everyone on file is already in the group or invited." };
}

export async function postAction(_: FormState, form: FormData): Promise<FormState> {
  const id = str(form, "group");
  const body = str(form, "body", GROUP_POST_MAX);
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write something first." };
  const r = await call("group_post_add", { p_group: id, p_body: body }, "The post didn't send. Check your signal and try again.");
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(back(str(form, "slug")));
  return { done: true };
}

export async function deletePostAction(form: FormData) {
  const id = str(form, "post");
  const slug = str(form, "slug");
  if (isUuid(id)) await call("group_post_delete", { p_post: id });
  revalidatePath(back(slug));
  redirect(back(slug));
}

export async function chatSendAction(_: FormState, form: FormData): Promise<FormState> {
  const id = str(form, "group");
  const body = str(form, "body", GROUP_MESSAGE_MAX);
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const r = await call("group_chat_send", { p_group: id, p_body: body }, "Not sent. Check your signal and tap Send again.");
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(back(str(form, "slug"), "/chat"));
  return { done: true };
}

export async function deleteChatAction(form: FormData) {
  const id = str(form, "message");
  const slug = str(form, "slug");
  if (isUuid(id)) await call("group_chat_delete", { p_id: id });
  revalidatePath(back(slug, "/chat"));
  redirect(back(slug, "/chat"));
}

// Share a ride (to a group, or to the feed when no group) or this month's stats card (group only).
export async function shareRideAction(_: FormState, form: FormData): Promise<FormState> {
  const group = str(form, "group");
  const ride = str(form, "ride");
  const note = str(form, "note", 2000);
  const what = str(form, "what");
  if (group && !isUuid(group)) return { error: "Reload the page and try again." };
  if (what === "stats") {
    if (!group) return { error: "Pick a group to share your stats with." };
    const r = await call("ride_stats_share", { p_group: group, p_note: note || null });
    if (!r.ok) return { error: r.error };
  } else {
    if (!isUuid(ride)) return { error: "Pick a ride to share." };
    const r = await call("ride_share", { p_log: ride, p_group: group || null, p_note: note || null });
    if (!r.ok) return { error: r.error };
  }
  const slug = str(form, "slug");
  revalidatePath(group ? back(slug) : "/feed");
  return { done: true, note: group ? "Shared with the group." : "Shared to your feed." };
}

const REPORT_KINDS = ["group", "group_post", "group_message", "meet_profile", "barn_announcement", "member"];
export async function reportAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = str(form, "kind");
  const id = str(form, "id");
  const reason = str(form, "reason");
  const note = str(form, "note", 1000);
  if (!REPORT_KINDS.includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const r = await call("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null }, "The report didn't send. Try again.");
  if (!r.ok) return { error: r.error };
  return { done: true };
}
