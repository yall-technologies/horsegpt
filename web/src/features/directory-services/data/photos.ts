import "server-only";
import { randomUUID } from "node:crypto";
import { stripLocation } from "@core/photos/strip-location";
import { supabaseServer } from "@core/supabase/server";
import type { Sent } from "./call";

/** Page and review photos are for every member. Visit and request photos open only for the people in them. */
export type PhotoPlace = "photos" | "records";
const LINK_SECONDS = 3600;
const MAX_MB = 5;
const KB = 1024;
const MAX_BYTES = MAX_MB * KB * KB;
const KINDS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Links to stored photos that work for an hour, by file path. */
export async function photoLinks(paths: (string | null | undefined)[], place: PhotoPlace = "photos"): Promise<Record<string, string>> {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!wanted.length) return {};
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(place).createSignedUrls(wanted, LINK_SECONDS);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

/** Puts the photos picked in a form into the member's own folder, with where they were taken removed. */
export async function storePhotos(userId: string, form: FormData, key: string, max: number, place: PhotoPlace = "photos"): Promise<Sent<string[]>> {
  const files = form.getAll(key).filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > max) return { ok: false, error: `Up to ${max} photos here.` };
  const sb = await supabaseServer();
  const paths: string[] = [];
  for (const file of files) {
    const ext = KINDS[file.type];
    if (!ext) return { ok: false, error: `${file.name} can't be used. Pick a JPG, PNG or WebP photo.` };
    if (file.size > MAX_BYTES) return { ok: false, error: `${file.name} is too big. Photos can be up to ${MAX_MB} MB.` };
    const path = `${userId}/directory/${randomUUID()}.${ext}`;
    const { error } = await sb.storage.from(place).upload(path, stripLocation(new Uint8Array(await file.arrayBuffer())).bytes, { contentType: file.type, upsert: false });
    if (error) return { ok: false, error: `${file.name} didn't upload. Check your signal and try again.` };
    paths.push(path);
  }
  return { ok: true, data: paths };
}
export async function dropPhotos(paths: string[], place: PhotoPlace = "photos"): Promise<void> {
  if (!paths.length) return;
  const sb = await supabaseServer();
  await sb.storage.from(place).remove(paths);
}
