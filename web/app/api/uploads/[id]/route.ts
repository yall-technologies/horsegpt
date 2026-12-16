import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@/lib/supabase/server";
import { applyDecisions } from "@/lib/extract/core";
import { getUpload, saveConfirmed } from "@/lib/data/uploads";
import { addResults, confirmResults } from "@/lib/data/results";

const Body = z.object({ decisions: z.record(z.string().max(80), z.string().max(40)) });

// POST { decisions }: the member's answers to the review. Saves only what they said yes to.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to save." }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Answer the questions first." }, { status: 400 });
  const up = await getUpload(id);
  if (!up.ok) return NextResponse.json({ error: up.error, missing: up.missing }, { status: up.missing ? 503 : 502 });
  if (!up.data || !up.data.proposal || !up.data.extractions) return NextResponse.json({ error: "That upload wasn't found." }, { status: 404 });
  if (up.data.status === "saved") return NextResponse.json({ recordId: up.data.record_id, already: true });
  const { record, plan } = applyDecisions(up.data.proposal, parsed.data.decisions, up.data.extractions);
  const saved = await saveConfirmed(id, parsed.data.decisions, record, plan);
  if (!saved.ok) return NextResponse.json({ error: saved.error, missing: saved.missing }, { status: saved.missing ? 503 : 502 });
  const recordId = saved.data.recordId;
  let resultsNote: string | null = null;
  if (recordId) {
    const horse = up.data.proposal.draft.earnings?.horse ?? plan.horse.name;
    const a = await addResults(recordId, id, horse, plan.results);
    const c = await confirmResults(recordId, plan.confirmed);
    if (!a.ok || !c.ok) resultsNote = "The horse page is saved. The results didn't save yet; they're kept on the upload so you can try again.";
  }
  return NextResponse.json({ recordId, resultsNote });
}
