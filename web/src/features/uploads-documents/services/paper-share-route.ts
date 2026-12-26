import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { BUCKET } from "../domain/uploads-data-shared";
import { FILE } from "../config/limits";
import { heicAsJpeg } from "./heic-as-jpeg";

type Shared = { file_path: string; mime_type: string; file_name: string | null; expires_at: string };
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" };
const SHOWN_IN_BROWSER = /^(image\/|application\/pdf$)/;
const HEIC = /^image\/hei[cf]$/;

const gone = (say: string, status: number) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${say}</title><body style="font:18px system-ui;max-width:600px;margin:40px auto;padding:0 16px"><h1>${say}</h1><p>Ask the person who sent it for a new link.</p></body></html>`,
  { status, headers: { ...HEAD, "content-type": "text/html; charset=utf-8" } });

/** GET /api/paper-share/<token>: one paper for someone without an account. The link shows this file and nothing else, and every opening is counted. */
export async function paperShareGet(_: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params;
  const svc = supabaseService();
  if (!svc || !(await readLiveFlag("paper_links_on"))) return gone("Links to papers are switched off right now.", 503);
  if (!TOKEN.test(token)) return gone("This link isn't right.", 404);
  const { data, error } = await svc.rpc("record_share_resolve", { p_token: token });
  if (error) return gone("This paper couldn't be opened. Try again in a minute.", 502);
  const file = (data as Shared[] | null)?.[0];
  if (!file) return gone("This link has run out or was taken back.", 404);
  // A video is too big to pass through here: it gets its own short address.
  if (file.mime_type.startsWith("video/")) {
    const signed = await svc.storage.from(BUCKET).createSignedUrl(file.file_path, FILE.signedLinkSeconds);
    return signed.data ? new Response(null, { status: 302, headers: { ...HEAD, location: signed.data.signedUrl } }) : gone("This paper couldn't be opened. Try again in a minute.", 502);
  }
  const stored = await svc.storage.from(BUCKET).download(file.file_path);
  if (stored.error || !stored.data) return gone("This paper couldn't be opened. Try again in a minute.", 502);
  const bytes = new Uint8Array(await stored.data.arrayBuffer());
  const jpeg = HEIC.test(file.mime_type) ? await heicAsJpeg(bytes) : null;
  const how = SHOWN_IN_BROWSER.test(file.mime_type) ? "inline" : "attachment";
  const name = encodeURIComponent((file.file_name ?? "paper").replace(HEIC.test(file.mime_type) && jpeg ? /\.hei[cf]$/i : /$^/, ".jpg"));
  return new Response(new Uint8Array(jpeg ?? bytes), { headers: { ...HEAD, "content-type": jpeg ? "image/jpeg" : file.mime_type, "content-disposition": `${how}; filename*=UTF-8''${name}`, ...(file.mime_type === "application/pdf" ? {} : { "content-security-policy": "default-src 'none'; sandbox" }) } });
}
