import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUpload } from "@/lib/data/uploads";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { UploadReviewPage } from "@/components/uploads/review-page";

export const metadata: Metadata = { title: "Check your upload" };

export default async function UploadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getUpload(id);
  if (!r.ok) return <div className="mt-4"><ErrorState title={r.missing ? "Uploads aren't switched on yet" : "This upload didn't load"} body={r.error} /></div>;
  if (!r.data) return <EmptyState className="mt-4" icon="doc" title="Upload not found" body="It may have been removed." action={{ label: "See your uploads", href: "/uploads" }} />;
  if (r.data.status === "saved" && r.data.record_id) redirect(`/horses/a-${r.data.record_id}`);
  if (!r.data.proposal) {
    const st = r.data.status;
    return <EmptyState className="mt-4" icon="doc"
      title={st === "failed" ? "I couldn't read these files" : st === "needs_review" ? "Read and waiting for you" : st === "cancelled" ? "Nothing saved" : "Still reading"}
      body={st === "failed" ? "Send a clearer photo, or the PDF itself, in chat."
        : st === "needs_review" ? "Checking these files here isn't switched on yet. Nothing is saved until you check them. To save them now, add the files again in chat."
        : st === "cancelled" ? "Nothing from these files was kept." : "Come back in a minute."}
      action={{ label: "Add files in chat", href: "/chat?attach=1" }} />;
  }
  return <UploadReviewPage uploadId={r.data.id} proposal={r.data.proposal} files={r.data.proposal.files} note={r.data.note} />;
}
