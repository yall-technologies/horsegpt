"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { getBusiness, getBusinessById, phoneMatches } from "@/lib/directory";
import { isLinkRole, HORSE_TIE_ROLES, type Listing } from "@/lib/directory-core";
import { isMissing } from "@core/data/safe";

// Writes for the business directory. The listing's facts always come from the directory itself (read here on the
// server with the lookup key), never from the form, so nobody can invent a business or change its facts.

const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const SLUG = /^[a-z0-9-]{3,80}$/;
function back(slug: string, msg: string, hash = "") {
  return `/businesses/${slug}?msg=${msg}${hash}`;
}

// Find or make the HorseGPT page for a listing (server only). Returns the page id, or null when not switched on.
async function ensurePage(l: Listing): Promise<string | null> {
  const svc = supabaseService();
  if (!svc) return null;
  const { data, error } = await svc.rpc("service_directory_page", {
    p_listing: l.listing_id, p_kind: l.page_kind, p_name: l.name, p_city: l.city, p_state: l.state,
    p_website: l.website && l.website.startsWith("https://") ? l.website : null, p_disciplines: l.disciplines ?? [],
  });
  if (error) {
    if (!isMissing(error)) console.error("[directory] page:", error.message);
    return null;
  }
  return data as string;
}

async function listingFrom(f: FormData): Promise<Listing> {
  const slug = text(f, "slug", 80);
  if (!SLUG.test(slug)) redirect("/businesses");
  const l = await getBusiness(slug).catch(() => null);
  if (!l) redirect("/businesses");
  return l;
}

// Claim this business: the member's phone must already be confirmed by a text code (sign-in system). The phone is
// read from the sign-in system, never from the form. Match with a listed number (3 or fewer on file) = approved.
export async function claimBusiness(f: FormData) {
  const code = text(f, "code", 80) || null;
  const l = code ? await listingForCode(code) : await listingFrom(f);
  if (!l) redirect(`/businesses?msg=bad_invite`);
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(`/businesses/${l.slug}`)}`);
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const phone = auth.user?.phone && auth.user.phone_confirmed_at ? auth.user.phone : null;
  if (!phone) redirect(back(l.slug, "phone_needed", "#claim"));
  let match = { matched: false, numbers_on_file: 0 };
  try {
    match = await phoneMatches(l.listing_id, phone);
  } catch {
    redirect(back(l.slug, "failed", "#claim"));
  }
  const page = await ensurePage(l);
  const svc = supabaseService();
  if (!page || !svc) redirect(back(l.slug, "not_ready", "#claim"));
  const { data, error } = await svc.rpc("service_directory_claim", {
    p_user: me.userId, p_page: page, p_phone_matched: match.matched, p_numbers_on_file: match.numbers_on_file, p_code: code,
  });
  if (error) {
    const m = error.message ?? "";
    const msg = m.includes("PHONE_NOT_VERIFIED") ? "phone_needed" : m.includes("ALREADY_CLAIMED") ? "already_claimed"
      : m.includes("CLAIM_OPEN") ? "claim_open" : m.includes("CLAIM_LIMIT") ? "limit" : isMissing(error) ? "not_ready" : "failed";
    if (msg === "failed") console.error("[directory] claim:", m);
    redirect(back(l.slug, msg, "#claim"));
  }
  revalidatePath(`/businesses/${l.slug}`);
  redirect(back(l.slug, data === "approved" ? "approved" : "pending", "#claim"));
}

async function listingForCode(code: string): Promise<Listing | null> {
  if (!/^[a-f0-9]{36}$/.test(code)) return null;
  const svc = supabaseService();
  if (!svc) return null;
  const { data } = await svc.rpc("service_directory_invite_listing", { p_code: code });
  if (!data) return null;
  return getBusinessById(String(data)).catch(() => null);
}

// Read-only for the claim-link page: which business a claim code is for (null when used, expired or unknown).
export async function businessForCode(code: string): Promise<Listing | null> {
  return listingForCode(code);
}

// A rider links themselves to a business. It waits for the business's yes.
export async function linkMe(f: FormData) {
  const l = await listingFrom(f);
  const role = text(f, "role", 20);
  if (!isLinkRole(role)) redirect(back(l.slug, "failed", "#link"));
  const page = await ensurePage(l);
  if (!page) redirect(back(l.slug, "not_ready", "#link"));
  const sb = await supabaseServer();
  const { error } = await sb.rpc("business_link_add", { p_page: page, p_role: role });
  if (error) redirect(back(l.slug, isMissing(error) ? "not_ready" : "failed", "#link"));
  revalidatePath(`/businesses/${l.slug}`);
  redirect(back(l.slug, "link_sent", "#link"));
}

export async function unlinkMe(f: FormData) {
  const l = await listingFrom(f);
  const id = text(f, "link", 40);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("business_link_remove", { p_link: id });
  if (error) redirect(back(l.slug, "failed", "#link"));
  revalidatePath(`/businesses/${l.slug}`);
  redirect(back(l.slug, "link_removed", "#link"));
}

// Tie one of my horses to the business (lives here, trained here...). Uses the horse ties; waits for the business.
export async function tieHorse(f: FormData) {
  const l = await listingFrom(f);
  const animal = text(f, "animal", 40);
  const role = text(f, "role", 30);
  if (!HORSE_TIE_ROLES.some(([r]) => r === role) || !/^[0-9a-f-]{36}$/.test(animal)) redirect(back(l.slug, "failed", "#horses"));
  const page = await ensurePage(l);
  if (!page) redirect(back(l.slug, "not_ready", "#horses"));
  const sb = await supabaseServer();
  const { error } = await sb.rpc("tie_add", { p_animal: animal, p_role: role, p_party_profile: page, p_source: "user", p_source_ref: "directory" });
  if (error) {
    if (!isMissing(error)) console.error("[directory] tie:", error.message);
    redirect(back(l.slug, isMissing(error) ? "not_ready" : "failed", "#horses"));
  }
  revalidatePath(`/businesses/${l.slug}`);
  redirect(back(l.slug, "tie_sent", "#horses"));
}
