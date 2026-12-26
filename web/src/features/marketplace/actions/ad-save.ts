"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getMyListing, saveListing, type Photo } from "@/lib/data/market";
import { checkAd, isKind, isUuid, PHOTO_MAX, priceToCents, readDetails, sectionOf, type AdErrors, type AdInput } from "@/lib/market/core";
import { holdAdPhotos } from "../services/hold-ad-photos";
import { readAdPhotos } from "../services/read-ad-photos";

/** The longest each piece of text from the form may be. The database holds the same limits. */
const LONGEST = { path: 200, title: 120, registryId: 40, city: 60 };
const MOST_DISCIPLINES = 8;

type AdState = { errors?: AdErrors; message?: string } | null;

/** Saves a new ad or a change to one, live or as a draft. */
export async function saveAd(_: AdState, form: FormData): Promise<AdState> {
  const me = await getMe();
  if (!me) return { message: "Sign in again to post an ad." };
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const kind = s("kind");
  if (!isKind(kind)) return { message: "Pick what you're listing." };
  const existing = s("id");
  const isNew = !isUuid(existing);
  // New ads get their id in the browser first, so photos can go straight to storage under it.
  const id = isNew ? (isUuid(s("new_id")) ? s("new_id") : randomUUID()) : existing;
  const publish = s("intent") !== "draft";

  let kept: Photo[] = [];
  if (!isNew) {
    const cur = await getMyListing(id);
    if (!cur.listing) return { message: "That ad wasn't found, or it isn't yours." };
    const keep = new Set(form.getAll("keep_photo").map(String));
    kept = cur.listing.photos.filter((p) => keep.has(p.path)).map(({ path, alt }) => ({ path, alt }));
  }
  // Photos were sent from the browser straight to the member's own folder for this ad.
  const prefix = `${me.userId}/${id}/`;
  const added: Photo[] = form.getAll("photo_path").map(String).filter((p) => p.startsWith(prefix) && p.length < LONGEST.path && !p.includes(".."))
    .map((path) => ({ path, alt: null }));
  if (kept.length + added.length > PHOTO_MAX) return { errors: { photos: `Up to ${PHOTO_MAX} photos per ad.` } };

  const input: AdInput = {
    kind, title: s("title"), description: s("description"), price: s("price"), price_mode: s("price_mode"), breed: s("breed"), sex: s("sex"),
    color: s("color"), foal_year: s("foal_year"), height: s("height"), disciplines: form.getAll("disciplines").map(String).slice(0, MOST_DISCIPLINES), sire: s("sire"),
    dam: s("dam"), city: s("city"), state: s("state").toUpperCase(), video_url: s("video_url"), photoCount: kept.length + added.length,
  };
  const errors = checkAd(input, publish);
  // The database needs a photo for equipment and stock too; say so before anything is sent to it.
  const details = readDetails(kind, s);
  if (publish && !input.photoCount && !["tack", "property", "feed"].includes(sectionOf(kind, details.category))) errors.photos ??= "Add at least one photo before you publish. Ads with photos get far more questions.";
  if (Object.keys(errors).length) return { errors, message: "A few things need fixing before the ad can be saved." };

  const photos: Photo[] = [...kept, ...added];
  const animal = s("animal_id");
  const profile = s("profile_id");
  const horse = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"].includes(kind);
  if (publish) await readAdPhotos(id, photos.map((p) => p.path));
  const ad: Parameters<typeof saveListing>[0] = {
    id, kind, status: publish ? "active" : "draft", title: input.title.slice(0, LONGEST.title), description: input.description || null,
    price_cents: input.price_mode === "call" || input.price_mode === "free" ? null : priceToCents(input.price), price_mode: input.price_mode,
    animal_id: horse && isUuid(animal) ? animal : null, registry_horse_id: horse ? s("registry_horse_id").slice(0, LONGEST.registryId) || null : null,
    profile_id: isUuid(profile) ? profile : null,
    breed: horse ? input.breed || null : null, sex: horse ? input.sex || null : null, color: horse ? input.color || null : null,
    foal_year: horse && input.foal_year ? Number(input.foal_year) : null, height_hands: horse && input.height ? Number(input.height) : null,
    disciplines: horse ? input.disciplines : [], sire: horse ? input.sire || null : null, dam: horse ? input.dam || null : null,
    city: input.city.slice(0, LONGEST.city) || null, state: input.state || null, details, photos, video_url: input.video_url || null,
    share_records: horse && form.get("share_records") === "yes",
  };
  const r = await saveListing(ad, isNew);
  if (!r.ok && r.held) {
    // Nothing typed is lost: the ad is kept as a draft while staff look at the photos.
    const kept = await saveListing({ ...ad, status: "draft" }, isNew);
    if (kept.ok && await holdAdPhotos(id)) redirect("/market/mine?saved=photos");
  }
  if (!r.ok) return { message: r.error };
  revalidatePath("/market");
  revalidatePath("/market/mine");
  redirect(publish ? `/market/${id}?posted=1` : "/market/mine?saved=draft");
}
