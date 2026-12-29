import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getMe, supabaseServer } from "@core/supabase/server";
import { keepFlyerToFile, readFlyer, storeFile } from "@features/uploads-documents/server";
import { draftFromFlyer } from "@features/uploads-documents";
import { createDraftFromFlyer } from "@/lib/data/events";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { stripLocation } from "@core/photos/strip-location";

export const maxDuration = 60;
const MAX_BYTES = 4 * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp)$/;

// POST multipart (file = a flyer photo or PDF). Keeps the file in the member's own folder, reads it with the model,
// and makes a DRAFT event only they can see. Then sends them to the draft to check and fix it.
// When no AI can read it now, the flyer waits in the reading line and becomes the draft once it is read.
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
  const later = async () => {
    const batch = randomUUID();
    const kept = await storeFile(me.userId, batch, 0, file);
    const problem = kept.ok ? await keepFlyerToFile(me.userId, batch, kept.data) : kept.error;
    return problem ? back(problem) : NextResponse.redirect(new URL("/events/import?waiting=1", req.url), 303);
  };
  if (stop) return later();
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Photos go in the photos bucket (members can see them once the event is published); PDFs stay private.
  const sb = await supabaseServer();
  const name = file.name.replace(/[^\w.-]+/g, "_").slice(-60) || "flyer";
  const path = `${me.userId}/event-flyers/${randomUUID()}-${name}`;
  const up = await sb.storage.from(isPdf ? "records" : "photos").upload(path, stripLocation(bytes).bytes, { contentType: isPdf ? "application/pdf" : file.type, upsert: false });
  if (up.error) console.error("[events] flyer store:", up.error.message);

  const { read, error, noAi, aiDown } = await readFlyer({ name: file.name, type: file.type }, bytes, me.userId);
  if (!read) {
    console.error("[events] flyer read:", error);
    if (noAi) await giveBack(me.userId, "reader");
    if (noAi || aiDown) {
      if (!up.error) await sb.storage.from(isPdf ? "records" : "photos").remove([path]); // the waiting copy is the one kept
      return later();
    }
    return back("I couldn't read that flyer. Try a sharper, straight-on photo, or the PDF.");
  }
  if (!read.is_event_flyer) return back("That doesn't look like an event flyer or prize list. Try another file.");
  const draft = draftFromFlyer(read, todayIn(await getTz()));
  const saved = await createDraftFromFlyer(draft, up.error ? null : path);
  if (!saved.ok) return back(saved.error);
  return NextResponse.redirect(new URL(`/events/drafts/${saved.id.id}?new=1`, req.url), 303);
}
