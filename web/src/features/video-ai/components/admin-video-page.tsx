import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@features/admin-support/server";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { ReportsTab } from "./admin/reports-tab";
import { ModelsTab } from "./admin/models-tab";
import { PatternsTab } from "./admin/patterns-tab";
import { SourcesTab } from "./admin/sources-tab";
import { ClipsTab } from "./admin/clips-tab";
import { ClaimsTab } from "./admin/claims-tab";

export const adminVideoMetadata: Metadata = { title: "Video app" };

const TABS = [
  { key: "reports", label: "Reports", view: ReportsTab },
  { key: "models", label: "Models", view: ModelsTab },
  { key: "patterns", label: "Patterns", view: PatternsTab },
  { key: "events", label: "Event videos", view: SourcesTab },
  { key: "clips", label: "Clips", view: ClipsTab },
  { key: "claims", label: "Claims waiting", view: ClaimsTab },
] as const;

// Staff: reports of runs, which video models may run, patterns, event videos, clips and claims.
export async function AdminVideoPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab } = await searchParams;
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const View = current.view;
  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Video app" sub="Reports of runs, the video models, patterns and event clips. Every change is kept in the log."
        action={<Link href="/admin/settings#video" className="inline-flex min-h-11 items-center font-semibold">Video settings and switches</Link>} />
      <Tabs label="Video app sections" current={current.key} items={TABS.map((t) => ({ key: t.key, label: t.label, href: `/admin/video?tab=${t.key}` }))} />
      <View />
    </div>
  );
}
