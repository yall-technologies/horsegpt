import "server-only";
import { db, savedError } from "@core/data/db";

/** A file on the event (flyer or venue map): a short-lived link when the member may read it. */
export async function eventFileUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  if (/^https:\/\//.test(path)) return path;
  const { sb } = await db();
  for (const bucket of ["photos", "records"]) {
    const { data } = await sb.storage.from(bucket).createSignedUrl(path, 60 * 30);
    if (data?.signedUrl) return data.signedUrl;
  }
  return null;
}
export const err = (e: { code?: string; message?: string } | null, where: string, map: [RegExp, string][] = []): { ok: false; error: string } => {
  const msg = e?.message ?? "";
  for (const [re, text] of map) if (re.test(msg)) return { ok: false, error: text };
  return savedError(e, where);
};
