import { EmptyState, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { searchPages } from "../services/search-pages";
import { claimTokenFor } from "../services/claim-token-for";

const ROLE = { person: "Owner", business: "Producer", ranch: "Producer", horse: "Horse" } as const;

export async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const rows = await searchPages(q);
  const tokens = await Promise.all(rows.map((r) => r.claim_status === "claimed" ? Promise.resolve(null) : claimTokenFor(r.entity_uuid)));
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="HorsePages" sub="Public directory of people, barns, ranches and horses. Unclaimed pages stay searchable." />
      <form role="search" action="/directory" className="grid gap-2">
        <label htmlFor="q">Name or town</label>
        <input id="q" name="q" defaultValue={q} className="input min-h-12" />
      </form>
      {rows.length === 0 ? (
        <EmptyState title="No pages yet" body="Public horse and barn pages show here as soon as they are listed." />
      ) : (
        <ul className="grid gap-3">
          {rows.map((row, i) => (
            <li key={row.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <EntityShell
                entityType={row.kind === "horse" ? "animal" : row.kind === "person" ? "person" : "organization"}
                entityUuid={row.entity_uuid}
                title={row.title}
                role={ROLE[row.kind as keyof typeof ROLE] ?? "Owner"}
                claimed={row.claim_status === "claimed"}
                claimToken={tokens[i]}
              />
              <ReportBlock targetHref={`/directory#${row.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
