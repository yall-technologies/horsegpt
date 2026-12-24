import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { areaWords } from "../domain/guide-blocks";
import { listGuides } from "../services/list-guides";
import { Section } from "./bits";
import { GuideForm } from "./guide-form";

export const adminGuidesMetadata: Metadata = { title: "Guides (admin)" };

/** Staff write and change the guides members read. */
export async function AdminGuidesPage() {
  await requireAdmin();
  const { rows, state } = await listGuides();
  return (
    <>
      <PageHeader title="Guides" sub="What members read under Help and support, Guides. Every change goes in the audit log." />
      {state === "error" && <p role="alert" className="error-box">The guides didn&rsquo;t load. Reload to try again.</p>}
      <Section id="guides-all" title="All guides">
        {rows.length === 0 ? <p className="text-muted">None yet.</p> : rows.map((g) => (
          <details key={g.id} className="rounded-[12px] border border-line px-4">
            <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{areaWords(g.area)}: {g.title}{g.published ? "" : " (hidden)"}</summary>
            <div className="grid gap-3 pb-4"><p><Link href={`/support/guides/${g.slug}`} className="inline-flex min-h-11 items-center underline">Read it as a member does</Link></p><GuideForm guide={g} /></div>
          </details>
        ))}
      </Section>
      <Section id="guide-new" title="Write a new guide"><GuideForm key={rows.length} guide={null} /></Section>
    </>
  );
}
