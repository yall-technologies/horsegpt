"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/data/groups";
import { isUuid } from "@/lib/social-core";
import { ANNOUNCE_BODY_MAX, ANNOUNCE_TITLE_MAX, isBarnAudience } from "@/lib/groups-core";
import type { FormState } from "../groups/actions";
import { barnOn, OFF_NOTE } from "@features/barn-manager/server";

// Barn owner or manager sends one announcement to everyone, clients or staff on the barn.
export async function announceAction(_: FormState, form: FormData): Promise<FormState> {
  const barn = String(form.get("barn") ?? "");
  const audience = String(form.get("audience") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, ANNOUNCE_TITLE_MAX);
  const body = String(form.get("body") ?? "").trim().slice(0, ANNOUNCE_BODY_MAX);
  if (!(await barnOn())) return { error: OFF_NOTE };
  if (!isUuid(barn)) return { error: "Pick a barn." };
  if (!isBarnAudience(audience)) return { error: "Pick who it's for." };
  if (!title || !body) return { error: "Write a title and a message.", text: body };
  const site = String(form.get("site") ?? "");
  const what = { p_barn: barn, p_audience: audience, p_title: title, p_body: body };
  const r = await call(isUuid(site) ? "barn_announce_at" : "barn_announce", isUuid(site) ? { ...what, p_site: site } : what, "Not sent. Check your signal and try again.");
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath("/barn-announcements");
  return { done: true, note: "Sent. Everyone it's for gets a notice." };
}
