import { memberLine } from "@core/policy/member-lines";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { buildProposal, type Extraction } from "../domain/extract-core";
import type { UploadFile } from "../domain/uploads-data-shared";
import { createUpload } from "./create-upload";
import { kindOf } from "./kind-of";
import { mimeOf } from "./mime-of";
import { readStoredFile } from "./read-stored-file";
import { saveReview } from "./save-review";
import { sha256Of } from "./sha256-of";
import { storeFile } from "./store-file";
import { matchContext } from "./match-context";
import { readIfAi } from "./read-if-ai";
import { backInLine } from "./back-in-line";
import { unreadableRead } from "./unreadable-read";
import { readQueueLater } from "./read-queue-later";
import { getSwitches } from "@core/switches/get-switches";
import { isVideoFile } from "@core/switches/switches-core";
import { FIELD, FILE } from "../config/limits";
import { BYTES_PER_MIB } from "@core/config/units";


const MAX_FILES = 6;
const CONFLICT = 409; // added before, so nothing new is in line
const ACCEPTED = 202; // kept, and read later: no AI is allowed or reachable right now
const MAX_BYTES = FILE.routeUploadMiB * BYTES_PER_MIB; // papers and photos sent through this route
const Stored = z.array(z.object({ path: z.string().max(400), name: z.string().max(200), size: z.number().int().nonnegative(), type: z.string().max(100), sha256: z.string().regex(/^[0-9a-f]{64}$/).optional() })).max(MAX_FILES);

// POST multipart form: uploadId (uuid made by the phone), note (what the member typed; kept on the upload), file (one or more),
// stored (JSON: files over 4 MB the phone already put in the member's private folder).
// Stores each file in the member's private folder and registers it (upload_create, batch = uploadId; the backend
// queues it, and read-queue.ts files what was read once the answer is sent), reads it with the model, matches what it read against the registry and the
// member's records, and returns the review. Nothing else is saved until they answer. The review is also kept with the
// files (upload_set_review) so it can be reopened from Uploads; the phone sends it back with the answers (app/api/uploads/[id]).
export async function uploadsPost(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to add files." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Those files didn't arrive. Try again." }, { status: 400 });
  const uploadId = String(form.get("uploadId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadId)) return NextResponse.json({ error: "Try adding the files again." }, { status: 400 });
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const storedParsed = Stored.safeParse(JSON.parse(String(form.get("stored") ?? "[]")));
  if (!storedParsed.success) return NextResponse.json({ error: "Try adding the files again." }, { status: 400 });
  const stored = storedParsed.data;
  if (files.length + stored.length === 0) return NextResponse.json({ error: "Pick a photo, PDF or video first." }, { status: 400 });
  if (files.length + stored.length > MAX_FILES) return NextResponse.json({ error: `Add up to ${MAX_FILES} files at a time.` }, { status: 400 });
  // Admin switches: "video" off refuses videos; "Stop AI" refuses reading files with the model.
  const sw = await getSwitches();
  if (sw.stopAi) return NextResponse.json({ error: await memberLine("upload_line_ai_paused") }, { status: 503 });
  if (!sw.video && [...files, ...stored].some((f) => isVideoFile(f))) return NextResponse.json({ error: "Videos are switched off right now. Send photos or PDFs." }, { status: 403 });
  const tooBig = files.find((f) => f.size > MAX_BYTES);
  if (tooBig) return NextResponse.json({ error: `${tooBig.name} is over 25 MB. Send a smaller photo or a PDF.` }, { status: 413 });
  const prefix = `${me.userId}/${uploadId}/`;
  if (stored.some((s) => !s.path.startsWith(prefix) || s.path.includes(".."))) return NextResponse.json({ error: "Try adding the files again." }, { status: 400 });

  // 1. Store (private folder per member).
  const saved: { file: UploadFile; bytes: Uint8Array | null }[] = [];
  for (const [i, f] of files.entries()) {
    const r = await storeFile(me.userId, uploadId, i, f);
    if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing }, { status: r.missing ? 503 : 502 });
    saved.push({ file: r.data, bytes: new Uint8Array(await f.arrayBuffer()) });
  }
  for (const s of stored) {
    const type = mimeOf(s.type, s.name);
    if (!type) return NextResponse.json({ error: `${s.name} isn't a file type I can keep. Send a photo, PDF, video, Word or Excel file.` }, { status: 415 });
    const kind = kindOf(type, s.name);
    // The file's fingerprint: sent by the phone, or worked out here (a video is read back only when the phone didn't send it).
    const bytes = kind === "video" && s.sha256 ? null : await readStoredFile(s.path);
    if (bytes && !bytes.ok) return NextResponse.json({ error: bytes.error, missing: bytes.missing }, { status: bytes.missing ? 503 : 502 });
    const data = bytes && bytes.ok ? bytes.data : null;
    saved.push({ file: { ...s, type, kind, sha256: s.sha256 ?? sha256Of(data!) }, bytes: kind === "video" ? null : data });
  }
  const created = await createUpload(uploadId, saved.map((s) => s.file));
  if (!created.ok) return NextResponse.json({ error: created.error, missing: created.missing }, { status: created.missing ? 503 : 502 });

  // Same file added before? Say so (the review still runs; matching keeps it from making duplicates).
  const seenBefore = created.data.filter((r) => r.duplicate).map((r) => ({ name: r.name, uploadId: r.uploadId, at: r.firstAddedAt }));

  // 2. Read each file.
  const reads = await Promise.all(saved.map(async (s) => ({ s, r: await readIfAi(s.file, s.bytes) })));
  // A file added before keeps its first upload: one that failed then goes back in line now.
  const noAi = reads.flatMap((x, i) => (!x.r.read && x.r.noAi ? [created.data[i]!.uploadId] : []));
  const inLine = noAi.length ? await backInLine(me.userId, noAi) : 0;
  const waits = inLine > 0 && inLine >= new Set(noAi).size;
  await readQueueLater(reads.map((x) => ({ path: x.s.file.path, read: x.r.read })));
  const unread = reads.filter((x) => !x.r.read).map((x) => x.s.file.name);
  if (unread.length) console.error("[uploads] not read:", reads.filter((x) => !x.r.read).map((x) => `${x.s.file.name}: ${x.r.error}`).join(" | "));
  if (noAi.length === reads.length) {
    return inLine > 0 ? NextResponse.json({ uploadId, waiting: true, seenBefore }, { status: ACCEPTED })
      : NextResponse.json({ uploadId, error: "You added this before, so it's already in your Uploads. Open it there.", unread, seenBefore }, { status: CONFLICT });
  }
  if (unread.length === reads.length) {
    return NextResponse.json({ uploadId, error: `I saved ${unread.length === 1 ? "the file" : "the files"} but couldn't read ${unread.length === 1 ? "it" : "them"} just now. Try again in a minute, or send a clearer photo.`, unread }, { status: 502 });
  }

  // Every file kept is in the review, in the order added; one the reader couldn't open shows as "couldn't read" with a tip.
  const extractions: Extraction[] = reads.map(({ s, r }) => ({ file: { ...s.file, pages: r.pages }, read: r.read ?? unreadableRead(s.file.name, waits && r.noAi) }));

  // 3. Match and build the review.
  const ctx = await matchContext(extractions);
  const proposal = buildProposal(extractions, ctx);
  await saveReview(uploadId, { note: String(form.get("note") ?? "").slice(0, FIELD.note) || null, proposal, extractions });
  return NextResponse.json({ uploadId, proposal, extractions, unread, seenBefore, savedForLater: false });
}
