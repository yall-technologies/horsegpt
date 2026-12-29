import { memberLine } from "@core/policy/member-lines";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { buildProposal, type Extraction } from "../domain/extract-core";
import { getUpload } from "./get-upload";
import { readStoredFile } from "./read-stored-file";
import { saveReview } from "./save-review";
import { storedFilesOf } from "./stored-files-of";
import { matchContext } from "./match-context";
import { readIfAi } from "./read-if-ai";
import { unreadableRead } from "./unreadable-read";
import { NOT_WAITING_NOTE, WAITING_NOTE } from "../domain/uploads-ai-shared";
import { backInLine } from "./back-in-line";
import { readQueueLater } from "./read-queue-later";
import { getSwitches } from "@core/switches/get-switches";

// PUT: read an upload's files again (after "Couldn't read" or a read that never finished). Nothing is saved to a horse here:
// the member gets the same review as when the files were first added, and answers it before anything is kept.
export async function uploadPut(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to read your files." }, { status: 401 });
  const { id } = await params;
  const sw = await getSwitches();
  if (sw.stopAi) return NextResponse.json({ error: await memberLine("upload_line_ai_paused") }, { status: 503 });
  const up = await getUpload(id);
  if (!up.ok) return NextResponse.json({ error: up.error, missing: up.missing }, { status: up.missing ? 503 : 502 });
  if (!up.data) return NextResponse.json({ error: "That upload wasn't found." }, { status: 404 });
  if (up.data.status === "saved") return NextResponse.json({ error: "These files are already saved." }, { status: 409 });
  const files = await storedFilesOf(id);
  if (!files.ok) return NextResponse.json({ error: files.error, missing: files.missing }, { status: files.missing ? 503 : 502 });
  const mine = files.data.filter((f) => f.path?.startsWith(`${me.userId}/`));
  if (!mine.length) return NextResponse.json({ error: "The files for this upload weren't found. Add them again in chat." }, { status: 404 });

  const reads = await Promise.all(mine.map(async (file) => {
    if (file.kind === "video") return { file, r: await readIfAi(file, null) };
    const bytes = await readStoredFile(file.path!);
    if (!bytes.ok) return { file, r: { read: null, model: null, error: bytes.error, ms: 0, pages: null } };
    return { file, r: await readIfAi(file, bytes.data) };
  }));
  const noAi = reads.filter((x) => !x.r.read && "noAi" in x.r && x.r.noAi).length;
  const waits = noAi > 0 && (await backInLine(me.userId, [id])) >= noAi;
  await readQueueLater(reads.map((x) => ({ path: x.file.path, read: x.r.read })));
  const unread = reads.filter((x) => !x.r.read).map((x) => x.file.name);
  if (unread.length) console.error("[uploads] read again, not read:", reads.filter((x) => !x.r.read).map((x) => `${x.file.name}: ${x.r.error}`).join(" | "));
  if (noAi === reads.length) return NextResponse.json({ uploadId: id, error: waits ? WAITING_NOTE : NOT_WAITING_NOTE, unread }, { status: 503 });
  if (unread.length === reads.length) {
    return NextResponse.json({ uploadId: id, error: `I still couldn't read ${unread.length === 1 ? "it" : "them"}. Try again in a minute, or send a clearer photo.`, unread }, { status: 502 });
  }
  const extractions: Extraction[] = reads.map(({ file, r }) => ({ file: { ...file, pages: r.pages }, read: r.read ?? unreadableRead(file.name, waits && "noAi" in r && r.noAi) }));
  const ctx = await matchContext(extractions);
  const proposal = buildProposal(extractions, ctx);
  await saveReview(id, { note: up.data.note, proposal, extractions });
  return NextResponse.json({ uploadId: id, proposal, extractions, unread });
}
