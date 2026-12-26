import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { readyReplies } from "../server/support";
import { Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { NotOnYet } from "./bits";
import { CopyButton } from "@core/ui/copy-button";
import { ReadyReplyForm } from "./ready-reply-form";

export const metadata: Metadata = { title: "Ready-made replies (admin)" };

export async function SupportReplies() {
  await requireAdmin();
  const res = await readyReplies();
  return (
    <>
      <p className="mb-2"><Link href="/admin/support" className="inline-flex min-h-11 items-center">Back to support</Link></p>
      <PageHeader title="Ready-made replies" sub="Answers to the most common questions. Copy one, then change anything that doesn't fit the member's case." />
      {res.state === "ok" && (
        <details className="mb-4 rounded-[16px] border border-line bg-side px-4">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Add a reply</summary>
          <div className="pb-4"><ReadyReplyForm /></div>
        </details>
      )}
      {res.state === "error" ? <ErrorState title="Replies didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Ready-made replies" />
        : res.rows.length === 0 ? <EmptyState icon="copy" title="No replies yet" body="Add the answer you type most often, and it will be ready on every ticket." />
        : (
          <ul className="grid gap-3 md:grid-cols-2">
            {res.rows.map((r) => (
              <li key={r.id}>
                <Card className="grid h-full content-start gap-2">
                  <h2 className="text-[17px]">{r.title}</h2>
                  <p className="whitespace-pre-wrap text-[15px] long-text">{r.body}</p>
                  <div className="mt-1"><CopyButton text={r.body} label={`Copy the "${r.title}" reply`} /></div>
                  <details>
                    <summary className="min-h-11 cursor-pointer py-3 font-semibold">Edit or remove</summary>
                    <ReadyReplyForm reply={r} />
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
