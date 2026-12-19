import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { applyDecisions, type Extraction, type Proposal } from "../domain/extract-core";
import { getUpload } from "./get-upload";
import { saveConfirmed } from "./save-confirmed";
import { saveReview } from "./save-review";
import { uploadRowIds } from "./upload-row-ids";
import { addResults, confirmResults } from "@/lib/data/results";
import { FIELD, LIST } from "../config/limits";

// The review comes back from the phone with the answers (it is also kept with the files, but the phone's copy is the one answered). It only shapes what the member saves to their own horse and runs, which
// row security already limits to what they may write themselves.
const Body = z.object({
  decisions: z.record(z.string().max(FIELD.name), z.string().max(FIELD.id)),
  proposal: z.custom<Proposal>((v) => typeof v === "object" && v !== null && Array.isArray((v as Proposal).steps) && typeof (v as Proposal).draft === "object"),
  extractions: z.array(z.custom<Extraction>((v) => typeof v === "object" && v !== null && "read" in (v as object) && "file" in (v as object))).max(LIST.extractionsPerPost),
});


// POST { decisions, proposal, extractions }: the member's answers to the review. Saves only what they said yes to.
export async function uploadPost(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
