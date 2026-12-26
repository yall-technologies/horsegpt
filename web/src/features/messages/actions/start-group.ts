"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/social-core";
import { PEOPLE_IN_NEW_GROUP } from "../config/ui";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";
import { rows } from "../services/rows";

/** A group chat is a private group: hidden from search, and people join only when they accept the invite. */
export async function startGroup(_: FormResult, form: FormData): Promise<FormResult> {
  const name = String(form.get("name") ?? "").trim();
  const people = [...new Set(form.getAll("person").map(String))].filter(isUuid).slice(0, PEOPLE_IN_NEW_GROUP);
  if (!name) return { error: "Give the group a name." };
  if (!people.length) return { error: "Add at least one person." };
  const made = await ask<{ id: string; slug: string }[]>("group_create", { p_name: name, p_kind: "other", p_join_rule: "invite", p_visibility: "hidden" }, "The group didn't start. Try again.");
  if (!made.ok) return { error: made.error };
  const group = made.data[0];
  if (!group) return { error: "The group didn't start. Try again." };
  const invites = await Promise.all(people.map(async (user) => {
    const no = (await rows<{ member_no: number }>("member_card", { p_user: user })).rows[0]?.member_no;
    return no ? (await ask("group_invite", { p_group: group.id, p_member_no: no })).ok : false;
  }));
  const missed = invites.filter((ok) => !ok).length;
  revalidatePath("/messages", "layout");
  redirect(missed ? `/groups/${group.slug}?show=members` : `/messages/${group.id}`);
}
