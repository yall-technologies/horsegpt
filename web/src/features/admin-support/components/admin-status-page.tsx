import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { StatusNoticeCard, getStatusBoard } from "@features/trust-safety/server";
import { requireAdmin } from "../server/admin";
import { Section } from "./bits";
import { StatusPostForm } from "./status-post-form";

export const adminStatusMetadata: Metadata = { title: "Status page (admin)" };

/** Staff tell everyone what is broken, and when it is fixed. */
export async function AdminStatusPage() {
  await requireAdmin();
  const board = await getStatusBoard();
  if (!board) return <><PageHeader title="Status page" /><p role="alert" className="error-box">The status page didn&rsquo;t load. Reload to try again.</p></>;
  const open = board.notices.filter((n) => !n.fixed_at);
  return (
    <>
      <PageHeader title="Status page" sub="What you post here shows to everyone, signed in or not, right away." />
      <p className="mb-6"><Link href="/status" className="font-semibold text-teal underline">Open the status page</Link></p>
      <Section id="status-open" title="Open problems">
        {open.length === 0 ? <p className="text-muted">None.</p> : open.map((n) => (
          <div key={n.id} className="grid gap-3"><StatusNoticeCard notice={n} /><StatusPostForm key={n.updates.length} notice={n.id} parts={board.parts} /></div>
        ))}
      </Section>
      <Section id="status-new" title="Post a new problem"><StatusPostForm key={board.notices.length} notice={null} parts={board.parts} /></Section>
    </>
  );
}
