"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { safeUrl } from "@/lib/news-core";

export type SponsorFormState = { error?: string; done?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Admins: add a sponsor (shown to members as a "Sponsored" card; never to anyone under 13).
export async function addSponsor(_: SponsorFormState, form: FormData): Promise<SponsorFormState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can add sponsors." };
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const blurb = String(form.get("blurb") ?? "").trim().slice(0, 280) || null;
  const website = safeUrl(String(form.get("website") ?? ""), undefined, true);
  const cta = String(form.get("cta_label") ?? "").trim().slice(0, 40) || "Visit website";
  const starts = String(form.get("starts_on") ?? "");
  const ends = String(form.get("ends_on") ?? "");
  if (name.length < 2) return { error: "Give the sponsor's name." };
  if (!website) return { error: "The website must start with https://" };
  if (starts && ends && DATE.test(starts) && DATE.test(ends) && ends < starts) return { error: "The end date is before the start date." };
  const sb = await supabaseServer();
  const { error } = await sb.from("sponsors").insert({
    name, blurb, website, cta_label: cta.length >= 2 ? cta : "Visit website",
    starts_on: DATE.test(starts) ? starts : null, ends_on: DATE.test(ends) ? ends : null,
  });
  if (error) return { error: "The sponsor wasn't saved. Try again." };
  revalidatePath("/sponsors");
  return { done: `${name} was added.` };
}

export async function setSponsorStatus(form: FormData) {
  const me = await getMe();
  const id = String(form.get("id") ?? "");
  const status = form.get("status") === "paused" ? "paused" : "active";
  if (!me?.isAdmin || !UUID.test(id)) return;
  const sb = await supabaseServer();
  await sb.from("sponsors").update({ status }).eq("id", id);
  revalidatePath("/sponsors");
}
