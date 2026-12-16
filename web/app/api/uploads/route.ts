import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@/lib/supabase/server";
import { buildProposal, type Extraction } from "@/lib/extract/core";
import { createUpload, findSameFile, kindOf, logExtraction, markFailed, readStoredFile, saveProposal, storeFile, type UploadFile } from "@/lib/data/uploads";
import { matchContext, readUploadedFile } from "@/lib/uploads-ai";

export const maxDuration = 60;

const MAX_FILES = 6;
const MAX_BYTES = 25 * 1024 * 1024; // papers and photos sent through this route
const Stored = z.array(z.object({ path: z.string().max(400), name: z.string().max(200), size: z.number().int().nonnegative(), type: z.string().max(100) })).max(MAX_FILES);

// POST multipart form: uploadId (uuid made by the phone), note (what the member typed), file (one or more),
// stored (JSON: files over 4 MB the phone already put in the member's private folder).
// Stores each file in the member's private folder, reads it with the model, matches what it read against
// the registry and the member's records, and returns the review. Nothing else is saved until they answer.
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to add files." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Those files didn't arrive. Try again." }, { status: 400 });
  const uploadId = String(form.get("uploadId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadId)) return NextResponse.json({ error: "Try adding the files again." }, { status: 400 });
  const note = String(form.get("note") ?? "").trim().slice(0, 2000) || null;
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const storedParsed = Stored.safeParse(JSON.parse(String(form.get("stored") ?? "[]")));
  if (!storedParsed.success) return NextResponse.json({ error: "Try adding the files again." }, { status: 400 });
  const stored = storedParsed.data;
  if (files.length + stored.length === 0) return NextResponse.json({ error: "Pick a photo, PDF or video first." }, { status: 400 });
  if (files.length + stored.length > MAX_FILES) return NextResponse.json({ error: `Add up to ${MAX_FILES} files at a time.` }, { status: 400 });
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
    const kind = kindOf(s.type, s.name);
    const bytes = kind === "video" ? null : await readStoredFile(s.path);
    if (bytes && !bytes.ok) return NextResponse.json({ error: bytes.error, missing: bytes.missing }, { status: bytes.missing ? 503 : 502 });
    saved.push({ file: { ...s, kind, sha256: "" }, bytes: bytes && bytes.ok ? bytes.data : null });
  }
  const created = await createUpload(uploadId, saved.map((s) => s.file), note);
  if (!created.ok) return NextResponse.json({ error: created.error, missing: created.missing }, { status: created.missing ? 503 : 502 });

  // Same file added before? Say so (the review still runs; matching keeps it from making duplicates).
  const seenBefore: { name: string; uploadId: string; at: string }[] = [];
  for (const s of saved) {
    if (!s.file.sha256) continue;
    const r = await findSameFile(s.file.sha256);
    if (r.ok && r.data && r.data.id !== uploadId) seenBefore.push({ name: s.file.name, uploadId: r.data.id, at: r.data.created_at });
  }

  // 2. Read each file.
  const reads = await Promise.all(saved.map(async (s) => {
    const r = await readUploadedFile(s.file, s.bytes);
    await logExtraction(uploadId, s.file.name, r.model, r.ms, r.error);
    return { s, r };
  }));
  const extractions: Extraction[] = reads.filter((x) => x.r.read).map(({ s, r }) => ({ file: { ...s.file, pages: r.pages }, read: r.read! }));
  const unread = reads.filter((x) => !x.r.read).map((x) => x.s.file.name);
  if (!extractions.length) {
    await markFailed(uploadId);
    return NextResponse.json({ uploadId, error: `I saved ${unread.length === 1 ? "the file" : "the files"} but couldn't read ${unread.length === 1 ? "it" : "them"} just now. Try again in a minute, or send a clearer photo.`, unread }, { status: 502 });
  }

  // 3. Match and build the review.
  const ctx = await matchContext(extractions);
  const proposal = buildProposal(extractions, ctx);
  const savedProposal = await saveProposal(uploadId, proposal, extractions);
  return NextResponse.json({ uploadId, proposal, unread, seenBefore, savedForLater: savedProposal.ok });
}
