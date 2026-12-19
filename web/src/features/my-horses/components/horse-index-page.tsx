import type { Metadata } from "next";
import { entityStats } from "@/lib/data/entities";
import { ENTITY_TABS, tabOf } from "@/lib/entity-core";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { LiveSearch } from "@/components/results/live-search";
import { count } from "@/components/results/format";
import { EntityHits } from "@/components/entities/search";
import { REF_TEXT } from "../domain/text-limits";

export const horseIndexMetadata: Metadata = { title: "Horses and people" };

const STAT_LABEL: Record<string, string> = { horse: "horses", horses: "horses", stallion: "stallions", stallions: "stallions", mare: "mares", mares: "mares", person: "people", people: "people", persons: "people" };

// One search box for every horse, stallion, mare, rider, breeder and owner we hold public records for.
export async function HorseIndexPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, REF_TEXT);
  const tab = tabOf(sp.kind);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const stats = await entityStats();
  const line = stats.state === "ok" && stats.rows.length
    ? stats.rows.filter((s) => STAT_LABEL[s.kind] && s.total > 0).map((s) => `${count(s.total)} ${STAT_LABEL[s.kind]}`).join(" · ")
    : "";
  const pageHref = (p: number) => `/horse?${new URLSearchParams({ q, ...(tab !== "all" ? { kind: tab } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;
  const href = (key: string) => `/horse?${new URLSearchParams({ ...(q ? { q } : {}), ...(key !== "all" ? { kind: key } : {}) })}`.replace(/\?$/, "");
  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <PageHeader title="Horses and people" sub={line ? `${line}. Public facts only: names, pedigree, results and sale prices.` : "Every horse, stallion, mare, rider, breeder and owner we hold public records for."} />
      <LiveSearch value={q} label="Horse or person name" placeholder="For example: Sample Quick Dash" extra={tab !== "all" ? { kind: tab } : undefined} />
      <Tabs label="What to search" current={tab} items={ENTITY_TABS.map((t) => ({ key: t.key, label: t.label, href: href(t.key) }))} />
      {q.length < 2
        ? <p className="text-[15.5px] text-muted">Type at least two letters of a name. Any word of the name works: first name, last name or part of a horse&apos;s name.</p>
        : <EntityHits q={q} tab={tab} page={page} pageHref={pageHref} />}
    </div>
  );
}
