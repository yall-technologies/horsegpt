import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@/lib/supabase/server";
import { applyDecisions, buildProposal, type Extraction, type Proposal } from "@/lib/extract/core";
import { getUpload, readStoredFile, saveConfirmed, saveReview, storedFilesOf, uploadRowIds } from "@/lib/data/uploads";
import { matchContext, readUploadedFile, unreadableRead } from "@/lib/uploads-ai";
import { getSwitches } from "@/lib/switches";

export const maxDuration = 300; // same as adding files: long Equi-Stat PDFs are read in pieces
import { addResults, confirmResults } from "@/lib/data/results";

// The review comes back from the phone with the answers (it is also kept with the files, but the phone's copy is the one answered). It only shapes what the member saves to their own horse and runs, which
// row security already limits to what they may write themselves.
const Body = z.object({
  decisions: z.record(z.string().max(80), z.string().max(40)),
  proposal: z.custom<Proposal>((v) => typeof v === "object" && v !== null && Array.isArray((v as Proposal).steps) && typeof (v as Proposal).draft === "object"),
  extractions: z.array(z.custom<Extraction>((v) => typeof v === "object" && v !== null && "read" in (v as object) && "file" in (v as object))).max(6),
});

// POST { decisions, proposal, extractions }: the member's answers to the review. Saves only what they said yes to.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to save." }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Answer the questions first." }, { status: 400 });
  const up = await getUpload(id);
  if (!up.ok) return NextResponse.json({ error: up.error, missing: up.missing }, { status: up.missing ? 503 : 502 });
  if (!up.data) return NextResponse.json({ error: "That upload wasn't found." }, { status: 404 });
  if (up.data.status === "saved" && up.data.record_id) return NextResponse.json({ recordId: up.data.record_id, already: true });
  const { proposal, extractions, decisions } = parsed.data;
  const { record, plan } = applyDecisions(proposal, decisions, extractions);
  const saved = await saveConfirmed(id, decisions, record, plan);
  if (!saved.ok) return NextResponse.json({ error: saved.error, missing: saved.missing }, { status: saved.missing ? 503 : 502 });
  const recordId = saved.data.recordId;
  await saveReview(id, { proposal, extractions, decisions, note: up.data.note, status: recordId ? "saved" : "nothing_saved" });
  let resultsNote: string | null = null;
  if (recordId) {
    const horse = proposal.draft.earnings?.horse ?? plan.horse.name;
    const uploadRow = (await uploadRowIds(id))[0] ?? null;
    const a = await addResults(recordId, uploadRow, horse, plan.results);
    const c = await confirmResults(recordId, plan.confirmed, uploadRow);
    if (!a.ok || !c.ok) resultsNote = "The horse is saved. The results didn't save yet; add the file again to try once more.";
  }
  return NextResponse.json({ recordId, resultsNote });
}

// PUT: read an upload's files again (after "Couldn't read" or a read that never finished). Nothing is saved to a horse here:
// the member gets the same review as when the files were first added, and answers it before anything is kept.
export async function PUT(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to read your files." }, { status: 401 });
  const { id } = await params;
  const sw = await getSwitches();
  if (sw.stopAi) return NextResponse.json({ error: "HorseGPT's AI is paused right now, so files can't be read. Try again a little later." }, { status: 503 });
  const up = await getUpload(id);
  if (!up.ok) return NextResponse.json({ error: up.error, missing: up.missing }, { status: up.missing ? 503 : 502 });
  if (!up.data) return NextResponse.json({ error: "That upload wasn't found." }, { status: 404 });
  if (up.data.status === "saved") return NextResponse.json({ error: "These files are already saved." }, { status: 409 });
  const files = await storedFilesOf(id);
  if (!files.ok) return NextResponse.json({ error: files.error, missing: files.missing }, { status: files.missing ? 503 : 502 });
  const mine = files.data.filter((f) => f.path?.startsWith(`${me.userId}/`));
  if (!mine.length) return NextResponse.json({ error: "The files for this upload weren't found. Add them again in chat." }, { status: 404 });

  const reads = await Promise.all(mine.map(async (file) => {
    if (file.kind === "video") return { file, r: await readUploadedFile(file, null) };
    const bytes = await readStoredFile(file.path!);
    if (!bytes.ok) return { file, r: { read: null, model: null, error: bytes.error, ms: 0, pages: null } };
    return { file, r: await readUploadedFile(file, bytes.data) };
  }));
  const unread = reads.filter((x) => !x.r.read).map((x) => x.file.name);
  if (unread.length) console.error("[uploads] read again, not read:", reads.filter((x) => !x.r.read).map((x) => `${x.file.name}: ${x.r.error}`).join(" | "));
  if (unread.length === reads.length) {
    return NextResponse.json({ uploadId: id, error: `I still couldn't read ${unread.length === 1 ? "it" : "them"}. Try again in a minute, or send a clearer photo.`, unread }, { status: 502 });
  }
  const extractions: Extraction[] = reads.map(({ file, r }) => ({ file: { ...file, pages: r.pages }, read: r.read ?? unreadableRead(file.name) }));
  const ctx = await matchContext(extractions);
  const proposal = buildProposal(extractions, ctx);
  await saveReview(id, { note: up.data.note, proposal, extractions });
  return NextResponse.json({ uploadId: id, proposal, extractions, unread });
}
