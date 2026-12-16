import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/data/admin";
import { readyReplies } from "@/lib/data/support";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export const metadata: Metadata = { title: "Ready-made replies (admin)" };

export default async function SupportReplies() {
  await requireAdmin();
  const res = await readyReplies();
  return (
    <>
      <p className="mb-2"><Link href="/admin/support" className="inline-flex min-h-11 items-center">Back to support</Link></p>
      <PageHeader title="Ready-made replies" sub="Answers to the most common questions. Copy one, then change anything that doesn't fit the member's case." />
      {res.state === "error" ? <ErrorState title="Replies didn't load" body="Reload the page to try again." />
        : res.rows.length === 0 ? <EmptyState icon="copy" title="No replies yet" body="Ready-made replies show up here once they are added to the database." />
        : (
          <ul className="grid gap-3 md:grid-cols-2">
            {res.rows.map((r) => (
              <li key={r.id}>
                <Card className="grid h-full content-start gap-2">
                  <h2 className="text-[17px]">{r.title}</h2>
                  <p className="whitespace-pre-wrap text-[15px] long-text">{r.body}</p>
                  <div className="mt-1"><CopyButton text={r.body} label={`Copy the "${r.title}" reply`} /></div>
                </Card>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
