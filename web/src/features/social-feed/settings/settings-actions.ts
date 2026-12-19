"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { MEMBER_FIELDS, isFieldLevel, isPostDefault } from "../config/fields";
import { saveFieldPicks, savePrefs, setCircleHide } from "./prefs-data";

export type SettingsState = { saved?: boolean; error?: string };
const NOT_ON = "This isn't switched on yet. Nothing was saved.";
const FAILED = "That didn't go through. Check your signal and try again.";
const fail = (missing?: boolean): SettingsState => ({ error: missing ? NOT_ON : FAILED });

// Default post audience + "share my contact when I follow", saved once for every post and follow.
export async function savePrefsAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const audience = form.get("post_audience");
  if (!isPostDefault(audience)) return { error: "Pick who sees your posts." };
  const r = await savePrefs({ post_audience: audience, share_on_follow: form.get("share_on_follow") === "on" });
  if (!r.ok) return fail(r.missing);
  revalidatePath("/settings/social");
  revalidatePath("/feed/new");
  return { saved: true };
}

// Every field's level in one save.
export async function saveFieldsAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const picks = MEMBER_FIELDS.map((f) => ({ field_key: f.key, level: form.get(f.key) }));
  if (!picks.every((p) => isFieldLevel(p.level))) return { error: "Reload the page and try again." };
  const r = await saveFieldPicks(picks.map((p) => ({ field_key: p.field_key, level: isFieldLevel(p.level) ? p.level : "public" })));
  if (!r.ok) return fail(r.missing);
  revalidatePath("/settings/social");
  revalidatePath("/members", "layout");
  return { saved: true };
}

// SO-16: hide or unhide a person from my circle. They aren't told.
export async function circleHideAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const id = String(form.get("user") ?? "");
  if (!isUuid(id) || id === me.userId) return { error: "Reload the page and try again." };
  const r = await setCircleHide(id, form.get("on") === "1");
  if (!r.ok) return fail(r.missing);
  revalidatePath("/settings/social");
  revalidatePath("/members", "layout");
  return { saved: true };
}
