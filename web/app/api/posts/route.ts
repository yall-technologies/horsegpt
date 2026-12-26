import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { createPost, deletePost, storePostMedia, type MediaItem } from "@/lib/data/social";
import { saveLinks } from "@features/uploads-documents/server";
import { addRunVideo, runToFilm } from "@features/results-standings/server";
import { parseLinks } from "@features/uploads-documents";
import { POST_FILES_MAX, POST_MAX, isAudience, isUuid } from "@/lib/social-core";

export const maxDuration = 60;

const MAX_BYTES = 25 * 1024 * 1024;
const Stored = z.array(z.object({ path: z.string().max(400), name: z.string().max(200), type: z.string().max(100) })).max(POST_FILES_MAX);
const opt = (v: FormDataEntryValue | null) => (isUuid(String(v ?? "")) ? String(v) : null);

// POST multipart form: postId (uuid made by the phone), body, audience, horse, profile, event, result, run (a published run the video shows),
// file (photos and short videos, up to 4 MB each in this request), stored (JSON: bigger files the phone
// already put in the member's folder in the private "post-media" bucket). Same pattern as /api/uploads, without the reading step.
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to post." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "The post didn't arrive. Try again." }, { status: 400 });
  const postId = String(form.get("postId") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, POST_MAX);
  const audience = String(form.get("audience") ?? "");
  if (!isUuid(postId) || !isAudience(audience)) return NextResponse.json({ error: "Reload the page and try again." }, { status: 400 });
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  let storedRaw: unknown = [];
  try { storedRaw = JSON.parse(String(form.get("stored") ?? "[]")); } catch { storedRaw = null; }
  const stored = Stored.safeParse(storedRaw);
  if (!stored.success) return NextResponse.json({ error: "Try adding the photos again." }, { status: 400 });
  if (!body && files.length + stored.data.length === 0 && !opt(form.get("result"))) return NextResponse.json({ error: "Write something or add a photo first." }, { status: 400 });
  if (files.length + stored.data.length > POST_FILES_MAX) return NextResponse.json({ error: `Add up to ${POST_FILES_MAX} photos or videos.` }, { status: 400 });
  const bad = files.find((f) => !/^(image|video)\//.test(f.type));
  if (bad) return NextResponse.json({ error: `${bad.name} isn't a photo or video.` }, { status: 400 });
  const tooBig = files.find((f) => f.size > MAX_BYTES);
  if (tooBig) return NextResponse.json({ error: `${tooBig.name} is over 25 MB. Send a shorter video.` }, { status: 413 });
  const prefix = `${me.userId}/${postId}/`;
  if (stored.data.some((s) => !s.path.startsWith(prefix) || s.path.includes(".."))) return NextResponse.json({ error: "Try adding the photos again." }, { status: 400 });

  const runToken = String(form.get("run") ?? "");
  const run = await runToFilm(runToken);
  if (runToken && !run) return NextResponse.json({ error: "We can't find that run any more. Open the show again and pick it." }, { status: 400 });
  if (run && ![...files, ...stored.data].some((f) => f.type.startsWith("video/"))) return NextResponse.json({ error: "Add a video of the run first." }, { status: 400 });

  const media: MediaItem[] = [];
  for (const [i, f] of files.entries()) {
    const r = await storePostMedia(me.userId, postId, i, f);
    if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing, file: f.name }, { status: r.missing ? 503 : 502 });
    media.push(r.data);
  }
  for (const s of stored.data) media.push({ path: s.path, name: s.name, type: s.type, kind: s.type.startsWith("video/") ? "video" : "photo" });

  const r = await createPost({
    id: postId, body, media, audience,
    horse: opt(form.get("horse")), profile: opt(form.get("profile")), event: opt(form.get("event")), result: opt(form.get("result")),
  });
  if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing }, { status: r.missing ? 503 : 400 });
  if (run) {
    const problem = await addRunVideo(r.data, run);
    if (problem) { await deletePost(r.data); return NextResponse.json({ error: problem }, { status: 400 }); }
  }
  // Every horse, farm, business or animal tagged (the first horse and page also show on the post itself).
  const tagged = parseLinks(String(form.get("links") ?? "[]").slice(0, 6000));
  if (tagged.length) await saveLinks("feed_post", r.data || postId, tagged);
  return NextResponse.json({ id: r.data || postId });
}
