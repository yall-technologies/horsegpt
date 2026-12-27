import { readSnapshot, snapshotHtml, verifyToken } from "@/lib/care-share";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";

// A shared care report for someone without an account (vet, show office, buyer). The link is signed and expires; the file it points to
// is a frozen copy of the sections the owner picked. Nothing else is readable through it. Under /api so no sign-in is asked for.
export const dynamic = "force-dynamic";
const HEAD = { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const gone = (msg: string, status = 404) => new Response(`<!doctype html><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><body style="font:18px system-ui;max-width:600px;margin:40px auto;padding:0 16px"><h1>${msg}</h1><p>Ask the person who sent it for a new link.</p>`, { status, headers: HEAD });

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const key = process.env.SUPABASE_SECRET_KEY;
  const svc = supabaseService();
  if (!key || !svc) return gone("Share links aren't switched on yet.", 503);
  const v = verifyToken(decodeURIComponent(token), key, Math.floor(Date.now() / 1000));
  if (!v || !plainPath(v.path)) return gone("This link has expired or isn't right.");
  const { data, error } = await svc.storage.from("records").download(v.path);
  if (error || !data) return gone("This link was taken back by its owner.");
  const snap = readSnapshot(await data.text());
  if (!snap) return gone("This report can't be shown.", 500);
  return new Response(snapshotHtml(snap), { headers: HEAD });
}
