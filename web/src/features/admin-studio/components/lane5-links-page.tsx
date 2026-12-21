import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";

export const lane5LinksMetadata: Metadata = { title: "Studio desks" };

export async function Lane5LinksPage({ title, body }: { title: string; body: string }) {
  await requireStudioAdmin();
  return (
    <>
      <PageHeader title={title} sub={body} />
      <ul className="grid gap-2">
        <li><Link href="/admin/settings">system_settings and feature_flags</Link></li>
        <li><Link href="/admin/pathways">graph pathways, UUID merge, redirects</Link></li>
        <li><Link href="/admin/dlq">event DLQ replay</Link></li>
        <li><Link href="/admin/same-names">Match review queue</Link></li>
        <li><Link href="/admin/support">Support desk</Link></li>
        <li><Link href="/admin/reports">Minors-first moderation</Link></li>
        <li><Link href="/api/health">Health and SLO</Link></li>
      </ul>
    </>
  );
}
