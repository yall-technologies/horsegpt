import "server-only";
import { randomUUID } from "node:crypto";
import { heicAsJpeg } from "@core/photos/heic-as-jpeg";
import { withoutLocation } from "@core/photos/strip-location";
import { supabaseService } from "@core/supabase/service";
import { db, SAVE_FAILED } from "./db";

/** iPhone photos are kept as JPG, because most browsers can't show HEIC. */
async function showable(file: File): Promise<File | null> {
  if (file.type !== "image/heic") return file;
  const bytes = await heicAsJpeg(new Uint8Array(await file.arrayBuffer()));
  return bytes ? new File([Uint8Array.from(bytes)], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" }) : null;
}

// A photo or paper saved with a record: it goes in the member's own private folder, without the place the photo was taken.
const BUCKET = "records", MOST_MB = 15, MB = 1_048_576, NAME_MAX = 80, OPEN_SECONDS = 600;
const KINDS = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]);

export type Kept = { path: string | null; error: string | null };
export async function keepFile(file: FormDataEntryValue | null, folder: string): Promise<Kept> {
  if (!(file instanceof File) || file.size === 0) return { path: null, error: null };
  if (file.size > MOST_MB * MB) return { path: null, error: `That file is too big. The most is ${MOST_MB} MB.` };
  if (!KINDS.has(file.type)) return { path: null, error: "Use a photo (JPG, PNG, WEBP, HEIC) or a PDF." };
  const { sb, userId } = await db();
  if (!userId) return { path: null, error: "Sign in again to save." };
  const kept = await showable(file);
  if (!kept) return { path: null, error: "That photo couldn't be read. Save it as a JPG and try again." };
  const path = `${userId}/${folder}/${randomUUID()}-${kept.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-NAME_MAX) || "file"}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, await withoutLocation(kept), { contentType: kept.type });
  return error ? { path: null, error: SAVE_FAILED } : { path, error: null };
}

/** Links that open for ten minutes. Pass only paths read from rows the member is allowed to see: this does not check again. */
export async function openFiles(paths: (string | null)[]): Promise<Map<string, string>> {
  const wanted = paths.filter((p): p is string => Boolean(p));
  const store = supabaseService()?.storage ?? (await db()).sb.storage;
  if (!wanted.length) return new Map();
  const { data } = await store.from(BUCKET).createSignedUrls(wanted, OPEN_SECONDS);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** Takes removed files out of the member's own folder. Somebody else's file stays with them. */
export async function dropFiles(paths: (string | null | undefined)[]): Promise<void> {
  const { sb, userId } = await db();
  const mine = paths.filter((p): p is string => Boolean(userId && p?.startsWith(`${userId}/`)));
  if (mine.length) await sb.storage.from(BUCKET).remove(mine);
}
