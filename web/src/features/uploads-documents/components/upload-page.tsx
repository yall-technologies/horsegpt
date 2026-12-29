import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUpload } from "../services/get-upload";
import { madeEvent } from "../services/made-event";
import { paperLines } from "../services/paper-lines";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { UploadReviewPage } from "./uploads/review-page";
import { PaperLinesPage } from "./uploads/paper-lines-page";
import { ReadAgain } from "./uploads/read-again";
import { SentBackNote } from "./uploads/sent-back-note";
import { WaitingNote } from "./uploads/waiting-note";

export const uploadMetadata: Metadata = { title: "Check your upload" };

export async function UploadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getUpload(id);
  if (!r.ok) return <div className="mt-4"><ErrorState title={r.missing ? "Uploads aren't switched on yet" : "This upload didn't load"} body={r.error} /></div>;
  if (!r.data) return <EmptyState className="mt-4" icon="doc" title="Upload not found" body="It may have been removed." action={{ label: "See your uploads", href: "/uploads" }} />;
  // What the reader found, line by line: shown once the horse is known, or when no review was made for these files.
  const saved = r.data.status === "saved" && Boolean(r.data.record_id);
  const read = saved || (!r.data.proposal && r.data.status === "needs_review") ? await paperLines(id) : null;
  const files = read?.ok ? read.data : [];
  if (saved && files.length) return <PaperLinesPage files={files} horseId={r.data.record_id} />;
  if (saved) redirect(`/horses/a-${r.data.record_id}`);
  const event = r.data.status === "saved" ? await madeEvent(id) : null;
  if (event) redirect(`/events/drafts/${event}`);
  if (!r.data.proposal) {
    const st = r.data.status;
    if (st === "waiting") return <WaitingNote className="mt-4" action={{ label: "See your uploads", href: "/uploads" }} />;
    if (st === "failed" && r.data.file_as) return <SentBackNote as={r.data.file_as} why={r.data.retake_tip} horseId={r.data.record_id} againId={r.data.tries_over ? id : null} />;
    const canReadAgain = st === "failed" || st === "needs_review";
    const title = st === "failed" ? "I couldn't read these files" : st === "needs_review" ? "Read and waiting for you" : st === "cancelled" ? "Nothing saved" : "Still reading";
    if (files.length) return (
      <PaperLinesPage files={files} horseId={null}>
        <ReadAgain uploadId={r.data.id} note={r.data.note} title="Not on your horse list yet?" body="Read the papers again and I'll help you make a page for this horse." />
      </PaperLinesPage>
    );
    if (canReadAgain) return <ReadAgain uploadId={r.data.id} note={r.data.note} title={title}
      body={st === "failed" ? "Your files are kept. Read them again, or send a clearer photo in chat." : "Nothing is saved until you check them. Read them here to get the questions."} />;
    return <EmptyState className="mt-4" icon="doc" title={title}
      body={st === "cancelled" ? "Nothing from these files was kept." : "Come back in a minute."}
      action={{ label: "Add files in chat", href: "/chat?attach=1" }} />;
  }
  return <UploadReviewPage uploadId={r.data.id} proposal={r.data.proposal} files={r.data.proposal.files} note={r.data.note} />;
}
