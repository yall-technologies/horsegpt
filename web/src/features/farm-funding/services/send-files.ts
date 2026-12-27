"use client";
// Photos and papers of a loss go straight to private storage from the phone; the server only gets where they went.
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { FILE } from "../config/limits";

const SAFE_NAME = -60, BASE36 = 36;
/** Sends the form's "files" and puts their places in the form instead. Returns what went wrong, or null. */
export async function sendFiles(f: FormData): Promise<{ ok: false; message: string } | null> {
  const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  f.delete("files");
  if (files.length > FILE.max) return { ok: false, message: "Add up to 8 files at a time." };
  const big = files.find((x) => x.size > FILE.maxBytes);
  if (big) return { ok: false, message: "One of those is too big. Keep each file under 15 MB." };
  const sb = supabaseBrowser();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, message: "Sign in again to save." };
  for (const [i, file] of files.entries()) {
    const path = `${u.user.id}/losses/${Date.now().toString(BASE36)}-${i}-${file.name.replace(/[^\w.-]+/g, "_").replace(/\.{2,}/g, ".").slice(SAFE_NAME)}`;
    const up = await sb.storage.from("records").upload(path, await withoutLocation(file), { contentType: file.type || undefined, upsert: false });
    if (up.error) return { ok: false, message: "A file didn't upload. Photos and PDFs work. Check your signal and try again." };
    f.append("file_path", path); f.append("file_name", file.name);
  }
  return null;
}
