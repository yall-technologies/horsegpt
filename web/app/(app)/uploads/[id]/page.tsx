import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUpload } from "@/lib/data/uploads";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { UploadReviewPage } from "@/components/uploads/review-page";
import { ReadAgain } from "@/components/uploads/read-again";

export const metadata: Metadata = { title: "Check your upload" };

export default async function UploadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getUpload(id);
  if (!r.ok) return <div className="mt-4"><ErrorState title={r.missing ? "Uploads aren't switched on yet" : "This upload didn't load"} body={r.error} /></div>;
  if (!r.data) return <EmptyState className="mt-4" icon="doc" title="Upload not found" body="It may have been removed." action={{ label: "See your uploads", href: "/uploads" }} />;
  if (r.data.status === "saved" && r.data.record_id) redirect(`/horses/a-${r.data.record_id}`);
  if (!r.data.proposal) {
    const st = r.data.status;
    const canReadAgain = st === "failed" || st === "needs_review";
    const title = st === "failed" ? "I couldn't read these files" : st === "needs_review" ? "Read and waiting for you" : st === "cancelled" ? "Nothing saved" : "Still reading";
    if (canReadAgain) return <ReadAgain uploadId={r.data.id} note={r.data.note} title={title}
      body={st === "failed" ? "Your files are kept. Read them again, or send a clearer photo in chat." : "Nothing is saved until you check them. Read them here to get the questions."} />;
    return <EmptyState className="mt-4" icon="doc" title={title}
      body={st === "cancelled" ? "Nothing from these files was kept." : "Come back in a minute."}
      action={{ label: "Add files in chat", href: "/chat?attach=1" }} />;
  }
  return <UploadReviewPage uploadId={r.data.id} proposal={r.data.proposal} files={r.data.proposal.files} note={r.data.note} />;
}
