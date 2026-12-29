import { EmptyState, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { searchPages } from "../services/search-pages";
import { ClaimInviteButton } from "./claim-invite-button";

const ROLE = { person: "Owner", business: "Producer", ranch: "Producer", horse: "Horse" } as const;

export async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const rows = await searchPages(q);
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
          {rows.map((row) => (
            <li key={row.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <EntityShell
                entityType={row.kind === "horse" ? "animal" : row.kind === "person" ? "person" : "organization"}
                entityUuid={row.entity_uuid}
                title={row.title}
                role={ROLE[row.kind as keyof typeof ROLE] ?? "Owner"}
                claimed={row.claim_status === "claimed"}
              />
              {row.claim_status === "claimed" ? null : <ClaimInviteButton entity={row.entity_uuid} />}
              <ReportBlock targetHref={`/directory#${row.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
