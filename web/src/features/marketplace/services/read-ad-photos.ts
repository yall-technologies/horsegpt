import "server-only";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";
import { printOfImage } from "./print-of-image";

const BUCKET = "listings";
const CATCH_UP = 10;
type AdPhoto = { path: string; listing_id: string; owner_id: string };
type Service = NonNullable<ReturnType<typeof supabaseService>>;

// The row goes in first: from then on the member can't swap the file, so what is read is what buyers see.
async function readOne(sb: Service, p: AdPhoto) {
  if (!plainPath(p.path)) return;
  const { error } = await sb.from("listing_photo_hashes").upsert(p, { onConflict: "path", ignoreDuplicates: true });
  if (error) return;
  const { data } = await sb.storage.from(BUCKET).download(p.path);
  const print = data && await printOfImage(new Uint8Array(await data.arrayBuffer()));
  if (print) await sb.from("listing_photo_hashes").update({ phash: print.bits, plain: print.plain }).eq("path", p.path);
}

/** Reads the prints of an ad's new photos, and a few from older live ads not read yet, so the database can compare them. */
export async function readAdPhotos(listingId: string, paths: string[]): Promise<void> {
  const sb = supabaseService();
  if (!sb || !paths.length) return;
  const { data: on } = await sb.rpc("ad_photo_check_on");
  if (on !== true) return;
  const { data: done } = await sb.from("listing_photo_hashes").select("path").in("path", paths).not("phash", "is", null);
  const known = new Set((done ?? []).map((d) => d.path as string));
  const { data: older } = await sb.rpc("ad_photos_unread", { p_limit: CATCH_UP });
  const mine = paths.filter((p) => !known.has(p)).map((path) => ({ path, listing_id: listingId, owner_id: path.split("/")[0] ?? "" }));
  await Promise.all([...mine, ...((older ?? []) as AdPhoto[]).filter((o) => !paths.includes(o.path))].map((p) => readOne(sb, p)));
}
