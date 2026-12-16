import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { JobForm } from "@/components/community/job-forms";
import { BackLink } from "@/components/community/view";
import { myPages } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Post a job" };

export default async function NewJobPage() {
  const pages = await myPages();
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/community/jobs">Jobs board</BackLink>
      <PageHeader title="Post a job" sub="Members can save it and reply to you. You can mark it filled any time." />
      <JobForm pages={pages.rows} />
    </div>
  );
}
