import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getMe, supabaseServer } from "@core/supabase/server";
import { readFlyer } from "@features/uploads-documents/server";
import { draftFromFlyer } from "@features/uploads-documents";
import { createDraftFromFlyer } from "@/lib/data/events";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { AI_NOT_NOW } from "@core/ai";
import { stripLocation } from "@core/photos/strip-location";

export const maxDuration = 60;
const MAX_BYTES = 4 * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp)$/;

// POST multipart (file = a flyer photo or PDF). Keeps the file in the member's own folder, reads it with the model,
// and makes a DRAFT event only they can see. Then sends them to the draft to check and fix it.
export async function POST(req: Request) {
  const back = (error: string) => NextResponse.redirect(new URL(`/events/import?error=${encodeURIComponent(error)}`, req.url), 303);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return back("Pick a photo or PDF of the flyer first.");
  if (file.size > MAX_BYTES) return back("That file is over 4 MB. Send a smaller photo or the PDF.");
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!isPdf && !IMAGE.test(file.type)) return back("Send a JPG, PNG or WebP photo, or a PDF.");
  const stop = await aiReaderStop("papers");
  if (stop) return back(`${stop} You can still fill in the event yourself.`);
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Photos go in the photos bucket (members can see them once the event is published); PDFs stay private.
  const sb = await supabaseServer();
  const name = file.name.replace(/[^\w.-]+/g, "_").slice(-60) || "flyer";
  const path = `${me.userId}/event-flyers/${randomUUID()}-${name}`;
  // Keeping the file and reading it don't depend on each other, so they run side by side. Each gets its own copy of the bytes.
  const [up, { read, error, noAi }] = await Promise.all([
    sb.storage.from(isPdf ? "records" : "photos").upload(path, stripLocation(bytes).bytes.slice(), { contentType: isPdf ? "application/pdf" : file.type, upsert: false }),
    readFlyer({ name: file.name, type: file.type }, bytes, me.userId)]);
  if (up.error) console.error("[events] flyer store:", up.error.message);

  if (!read) {
    console.error("[events] flyer read:", error);
    if (noAi) await giveBack(me.userId, "reader");
    if (noAi) return back(`${AI_NOT_NOW} You can still fill in the event yourself.`);
    return back("I couldn't read that flyer. Try a sharper, straight-on photo, or the PDF.");
  }
  if (!read.is_event_flyer) return back("That doesn't look like an event flyer or prize list. Try another file.");
  const draft = draftFromFlyer(read, todayIn(await getTz()));
  const saved = await createDraftFromFlyer(draft, up.error ? null : path);
  if (!saved.ok) return back(saved.error);
  return NextResponse.redirect(new URL(`/events/drafts/${saved.id.id}?new=1`, req.url), 303);
}
