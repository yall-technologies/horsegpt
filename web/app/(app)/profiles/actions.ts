"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { supabaseServer } from "@core/supabase/server";
import { KINDS, slugify, type Kind } from "@/lib/profiles";
import { isState } from "@core/config/states";

export type PState = { error?: string; field?: string };

function read(form: FormData) {
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const kind = s("kind") as Kind;
  const isMinor = kind === "rider" && form.get("is_minor") === "yes";
  return {
    kind,
    name: s("name"),
    is_minor: isMinor,
    about: s("about") || null,
    city: s("city") || null,
    state: s("state") || null,
    website: s("website") || null,
    disciplines: s("disciplines").split(",").map((d) => d.trim()).filter(Boolean).slice(0, 12),
    event_start: kind === "event" ? s("event_start") || null : null,
    event_end: kind === "event" ? s("event_end") || null : null,
    venue: kind === "event" ? s("venue") || null : null,
    visibility: form.get("visibility") === "private" ? "private" : "members",
  };
}

function check(v: ReturnType<typeof read>): PState | null {
  if (!KINDS.includes(v.kind)) return { error: "Pick what kind of page this is.", field: "kind" };
  if (!v.name) return { error: "Type a name for the page.", field: "name" };
  if (v.name.length > 120) return { error: "Names can be up to 120 characters.", field: "name" };
  if (v.is_minor && !/^([A-Z]\. ?){1,3}$/.test(v.name))
    return { error: "Riders under 18 are shown by initials only, like J. D.", field: "name" };
  if (v.state && !isState(v.state)) return { error: "Pick a state from the list.", field: "state" };
  if (v.website && !/^https:\/\/\S+$/.test(v.website)) return { error: "Websites must start with https://", field: "website" };
  if (v.about && v.about.length > 2000) return { error: "About can be up to 2,000 characters.", field: "about" };
  if (v.event_start && v.event_end && v.event_end < v.event_start) return { error: "The end date is before the start date.", field: "event_end" };
  return null;
}

export async function createProfile(_: PState, form: FormData): Promise<PState> {
  const v = read(form);
  const bad = check(v);
  if (bad) return bad;
  const sb = await supabaseServer();
  const base = slugify(v.is_minor ? `rider-${randomBytes(3).toString("hex")}` : v.name) || "page";
  let slug = base.length >= 3 ? base : `${base}-page`;
  for (let i = 0; i < 4; i++) {
    // The database swaps a teen's named address for a random one, so go to the address it saved.
    const { data, error } = await sb.from("profiles").insert({ ...v, slug }).select("slug").single();
    if (!error) { revalidatePath("/profiles"); redirect(`/profiles/${data.slug}`); }
    if (error.message.includes("HG_RATE_LIMIT")) return { error: "You've made all the pages you can today. You can make more tomorrow." };
    if (error.code !== "23505") return { error: "The page didn't save. Check the details and try again." };
    slug = `${base}-${randomBytes(2).toString("hex")}`;
  }
  return { error: "The page didn't save. Try a slightly different name." };
}

export async function updateProfile(_: PState, form: FormData): Promise<PState> {
  const slug = String(form.get("slug") ?? "");
  const v = read(form);
  const bad = check(v);
  if (bad) return bad;
  const sb = await supabaseServer();
  // A youth rider's page address must never carry a name, so it gets a random one.
  const newSlug = v.is_minor && !/^rider-[0-9a-f]+(-[0-9a-f]+)*$/.test(slug) ? `rider-${randomBytes(3).toString("hex")}` : slug;
  const { data: page } = await sb.from("profiles").select("id").eq("slug", slug).maybeSingle();
  const { error, count } = await sb.from("profiles").update({ ...v, slug: newSlug }, { count: "exact" }).eq("slug", slug);
  if (error || count === 0) return { error: "The changes didn't save. You can only edit pages you made." };
  // Read the address back: the database gives a teen's page a random one.
  const { data: saved } = await sb.from("profiles").select("slug").eq("id", page?.id ?? "").maybeSingle();
  const now = saved?.slug ?? newSlug;
  revalidatePath(`/profiles/${slug}`);
  revalidatePath(`/profiles/${now}`);
  redirect(`/profiles/${now}`);
}

export async function deleteProfile(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const sb = await supabaseServer();
  await sb.from("profiles").delete().eq("slug", slug);
  revalidatePath("/profiles");
  redirect("/profiles");
}

export async function deleteAnimal(form: FormData) {
  const id = String(form.get("id") ?? "");
  const slug = String(form.get("slug") ?? "");
  const sb = await supabaseServer();
  await sb.from("animals").delete().eq("id", id);
  revalidatePath(`/profiles/${slug}`);
  redirect(`/profiles/${slug}`);
}
