import { CAP_LINKS_JSON, CAP_POST_FILES, MB } from "../config/caps";
import { socialLimits } from "../config/limits";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { createPost, storePostMedia, type MediaItem } from "../feed/social-data";
import { applyRich } from "./rich-data";
import { applyCreator } from "../creator/creator-data";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { isAudience, isUuid } from "../domain/social-core";
import { extractUrls } from "../domain/link-meta";
import { readLinkCards } from "./link-reader";

const Stored = z.array(z.object({ path: z.string().max(400), name: z.string().max(200), type: z.string().max(100) })).max(CAP_POST_FILES);
const words = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;
const opt = (v: FormDataEntryValue | null) => (isUuid(String(v ?? "")) ? String(v) : null);

// POST multipart form: postId (uuid made by the phone), body, audience, horse, profile, event, result,
// file (photos and short videos, up to 4 MB each in this request), stored (JSON: bigger files the phone
// already put in the member's folder in the private "post-media" bucket). Same pattern as /api/uploads, without the reading step.
export async function postsPost(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to post." }, { status: 401 });
  const L = await socialLimits();
  const maxFiles = L.social_post_max_files;
  const maxBytes = L.social_post_upload_mb * MB;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "The post didn't arrive. Try again." }, { status: 400 });
  const postId = String(form.get("postId") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, L.social_post_max_chars);
  const audience = String(form.get("audience") ?? "");
  if (!isUuid(postId) || !isAudience(audience)) return NextResponse.json({ error: "Reload the page and try again." }, { status: 400 });
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  let storedRaw: unknown = [];
  try { storedRaw = JSON.parse(String(form.get("stored") ?? "[]")); } catch { storedRaw = null; }
  const stored = Stored.safeParse(storedRaw);
  if (!stored.success) return NextResponse.json({ error: "Try adding the photos again." }, { status: 400 });
  if (!body && files.length + stored.data.length === 0 && !opt(form.get("result"))) return NextResponse.json({ error: "Write something or add a photo first." }, { status: 400 });
  if (files.length + stored.data.length > maxFiles) return NextResponse.json({ error: `Add up to ${maxFiles} photos or videos.` }, { status: 400 });
  const bad = files.find((f) => !/^(image|video)\//.test(f.type));
  if (bad) return NextResponse.json({ error: `${bad.name} isn't a photo or video.` }, { status: 400 });
  const tooBig = files.find((f) => f.size > maxBytes);
  if (tooBig) return NextResponse.json({ error: `${tooBig.name} is over ${L.social_post_upload_mb} MB. Send a shorter video.` }, { status: 413 });
  const prefix = `${me.userId}/${postId}/`;
  if (stored.data.some((s) => !s.path.startsWith(prefix) || s.path.includes(".."))) return NextResponse.json({ error: "Try adding the photos again." }, { status: 400 });

  const media: MediaItem[] = [];
  for (const [i, f] of files.entries()) {
    const r = await storePostMedia(me.userId, postId, i, f);
    if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing, file: f.name }, { status: r.missing ? 503 : 502 });
    media.push(r.data);
  }
  for (const s of stored.data) media.push({ path: s.path, name: s.name, type: s.type, kind: s.type.startsWith("video/") ? "video" : "photo" });

  // Every horse, farm, business or animal tagged: all become post tags (so each horse page lists the post) and links.
  const tagged = parseLinks(String(form.get("links") ?? "[]").slice(0, CAP_LINKS_JSON));
  const ids = (kinds: string[], extra: string | null) => [...tagged.filter((t) => kinds.includes(t.kind)).map((t) => t.id), ...(extra ? [extra] : [])].filter(isUuid);
  const r = await createPost({
    id: postId, body, media, audience,
    horses: ids(["horse", "animal"], opt(form.get("horse"))), profiles: ids(["farm", "business"], opt(form.get("profile"))),
    event: opt(form.get("event")), result: opt(form.get("result")),
    narrow: { friends_only: form.get("share_with") === "friends", fans_only: form.get("share_with") === "fans", share_list: isUuid(String(form.get("share_with") ?? "")) ? String(form.get("share_with")) : null, draft: form.get("draft") === "1", actor_page_id: isUuid(String(form.get("actor_page_id") ?? "")) ? String(form.get("actor_page_id")) : null },
  });
  if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing }, { status: r.missing ? 503 : 400 });
  if (tagged.length) await saveLinks("feed_post", r.data || postId, tagged);
  const rich = await applyRich(r.data || postId, form);
  const earn = await applyCreator(r.data || postId, { sponsor: words(form.get("sponsor")), listing: words(form.get("listing_ref")), label: words(form.get("listing_label")) });
  // Link previews are read after the answer goes back, so a slow site never holds up the post (SO-11, SO-14).
  const urls = extractUrls(body, L.social_link_cards_per_post);
  if (urls.length) after(() => readLinkCards(urls));
  const warning = !rich.ok ? rich.error : !earn.ok ? earn.error : null;
  return NextResponse.json(warning ? { id: r.data || postId, warning } : { id: r.data || postId });
}
