"use server";
import { CAP_ABOUT, CAP_LIST_ITEMS, CAP_NAME, FOAL_YEAR_MIN, MIN_SLUG, RANDOM_SLUG_BYTES, SLUG_TRIES } from "../config/caps";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { supabaseServer } from "@core/supabase/server";
import { KINDS, slugify, type Kind } from "../domain/profiles";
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
    disciplines: s("disciplines").split(",").map((d) => d.trim()).filter(Boolean).slice(0, CAP_LIST_ITEMS),
    event_start: kind === "event" ? s("event_start") || null : null,
    event_end: kind === "event" ? s("event_end") || null : null,
    venue: kind === "event" ? s("venue") || null : null,
    visibility: form.get("visibility") === "private" ? "private" : "members",
  };
}

function check(v: ReturnType<typeof read>): PState | null {
  if (!KINDS.includes(v.kind)) return { error: "Pick what kind of page this is.", field: "kind" };
  if (!v.name) return { error: "Type a name for the page.", field: "name" };
  if (v.name.length > CAP_NAME) return { error: "Names can be up to 120 characters.", field: "name" };
  if (v.is_minor && !/^([A-Z]\. ?){1,3}$/.test(v.name))
    return { error: "Riders under 18 are shown by initials only, like J. D.", field: "name" };
  if (v.state && !isState(v.state)) return { error: "Pick a state from the list.", field: "state" };
  if (v.website && !/^https:\/\/\S+$/.test(v.website)) return { error: "Websites must start with https://", field: "website" };
  if (v.about && v.about.length > CAP_ABOUT) return { error: "About can be up to 2,000 characters.", field: "about" };
  if (v.event_start && v.event_end && v.event_end < v.event_start) return { error: "The end date is before the start date.", field: "event_end" };
  return null;
}

export async function createProfile(_: PState, form: FormData): Promise<PState> {
  const v = read(form);
  const bad = check(v);
  if (bad) return bad;
  const sb = await supabaseServer();
  const base = slugify(v.is_minor ? `rider-${randomBytes(RANDOM_SLUG_BYTES).toString("hex")}` : v.name) || "page";
  let slug = base.length >= MIN_SLUG ? base : `${base}-page`;
  for (let i = 0; i < SLUG_TRIES; i++) {
    const { error } = await sb.from("profiles").insert({ kind: v.kind, name: v.name, is_minor: v.is_minor, about: v.about, city: v.city, state: v.state, website: v.website, disciplines: v.disciplines, event_start: v.event_start, event_end: v.event_end, venue: v.venue, visibility: v.visibility, slug });
    if (!error) { revalidatePath("/profiles"); redirect(`/profiles/${slug}`); }
    if (error.message.includes("HG_RATE_LIMIT")) return { error: "You've made 20 pages today. You can make more tomorrow." };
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
  const newSlug = v.is_minor && !/^rider-[0-9a-f]+(-[0-9a-f]+)*$/.test(slug) ? `rider-${randomBytes(RANDOM_SLUG_BYTES).toString("hex")}` : slug;
  const { error, count } = await sb.from("profiles").update({ kind: v.kind, name: v.name, is_minor: v.is_minor, about: v.about, city: v.city, state: v.state, website: v.website, disciplines: v.disciplines, event_start: v.event_start, event_end: v.event_end, venue: v.venue, visibility: v.visibility, slug: newSlug }, { count: "exact" }).eq("slug", slug);
  if (error || count === 0) return { error: "The changes didn't save. You can only edit pages you made." };
  revalidatePath(`/profiles/${slug}`);
  revalidatePath(`/profiles/${newSlug}`);
  redirect(`/profiles/${newSlug}`);
}

export async function deleteProfile(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const sb = await supabaseServer();
  await sb.from("profiles").delete().eq("slug", slug);
  revalidatePath("/profiles");
  redirect("/profiles");
}

export async function addAnimal(_: PState, form: FormData): Promise<PState> {
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const slug = s("slug");
  const name = s("name");
  if (!name) return { error: "Type the horse's name.", field: "name" };
  const year = s("foal_year") ? Number(s("foal_year")) : null;
  if (year !== null && (!Number.isInteger(year) || year < FOAL_YEAR_MIN || year > new Date().getFullYear()))
    return { error: "Type a foaling year like 2018.", field: "foal_year" };
  const sb = await supabaseServer();
  const { data: farm } = await sb.from("profiles").select("id").eq("slug", slug).maybeSingle();
  if (!farm) return { error: "That farm page wasn't found." };
  const { error } = await sb.from("animals").insert({
    farm_id: farm.id, name, barn_name: s("barn_name") || null, breed: s("breed") || null,
    sex: s("sex") || null, color: s("color") || null, foal_year: year, sire: s("sire") || null, dam: s("dam") || null,
    visibility: form.get("visibility") === "private" ? "private" : "members",
  });
  if (error?.message.includes("HG_RATE_LIMIT")) return { error: "You've added 50 horses today. You can add more tomorrow." };
  if (error) return { error: "The horse didn't save. You can only add horses to your own farm or business." };
  revalidatePath(`/profiles/${slug}`);
  redirect(`/profiles/${slug}`);
}

export async function deleteAnimal(form: FormData) {
  const id = String(form.get("id") ?? "");
  const slug = String(form.get("slug") ?? "");
  const sb = await supabaseServer();
  await sb.from("animals").delete().eq("id", id);
  revalidatePath(`/profiles/${slug}`);
  redirect(`/profiles/${slug}`);
}
