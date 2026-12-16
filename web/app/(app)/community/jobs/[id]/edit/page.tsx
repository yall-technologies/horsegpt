import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui";
import { JobForm } from "@/components/community/job-forms";
import { BackLink, LoadFailed, NotOnYet } from "@/components/community/view";
import { getJob, myId, myPages } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [r, pages, me] = await Promise.all([getJob(id), myPages(), myId()]);
  if (r.state === "missing") return <NotOnYet what="Jobs" icon="ribbon" />;
  if (r.state === "error") return <LoadFailed what="This job" href={`/community/jobs/${id}/edit`} />;
  const j = r.rows[0];
  if (!j) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/community/jobs/${id}`}>Back to the post</BackLink>
      <PageHeader title="Edit post" />
      {j.poster_id === me ? <JobForm pages={pages.rows} existing={j} /> : <EmptyState icon="lock" title="Only the person who posted it can edit it" />}
    </div>
  );
}
