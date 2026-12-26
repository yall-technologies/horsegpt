"use client";
// Photos, screenshots and PDFs go straight to private storage from the phone; the server only gets where they went.
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { FILES } from "../config/books-limits";

const SAFE_NAME = -60;
const BASE36 = 36;

/** Uploads the form's "files" and puts their places in the form instead. Returns what went wrong, or null. */
export async function uploadFiles(fd: FormData): Promise<{ ok: false; message: string } | null> {
  const files = fd.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  fd.delete("files");
  if (!files.length) return null;
  if (files.length > FILES.max) return { ok: false, message: "Add up to 8 files at a time." };
  const big = files.find((x) => x.size > FILES.maxBytes);
  if (big) return { ok: false, message: `${big.name} is too big. Keep each file under 15 MB.` };
  const sb = supabaseBrowser();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, message: "Sign in again to save." };
  for (const [i, file] of files.entries()) {
    const path = `${u.user.id}/receipts/new-${Date.now().toString(BASE36)}-${i}-${file.name.replace(/[^\w.-]+/g, "_").slice(SAFE_NAME)}`;
    const up = await sb.storage.from("records").upload(path, await withoutLocation(file), { contentType: file.type || undefined, upsert: false });
    if (up.error) return { ok: false, message: `${file.name} didn't upload (photos, PDFs, Word and Excel files work). Nothing was saved: try again.` };
    fd.append("file_path", path); fd.append("file_name", file.name); fd.append("file_mime", file.type); fd.append("file_size", String(file.size));
  }
  return null;
}
