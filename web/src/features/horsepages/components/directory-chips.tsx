import { EntityChip } from "@core/ui";
import { searchPages } from "../services/search-pages";
import { claimTokenFor } from "../services/claim-token-for";

const ROLE = { person: "Owner", business: "Producer", ranch: "Producer", horse: "Horse" } as const;

export async function DirectoryChips({ q }: { q: string }) {
  const rows = await searchPages(q);
  if (rows.length === 0) return null;
  const tokens = await Promise.all(rows.map((r) => r.claim_status === "claimed" ? Promise.resolve(null) : claimTokenFor(r.entity_uuid)));
  return (
    <section aria-labelledby="shadow-h" className="mb-4 grid gap-2">
      <h2 id="shadow-h">Public horse and barn pages</h2>
      <ul className="grid gap-2">
        {rows.map((row, i) => (
          <li key={row.id}>
            <EntityChip
              role={ROLE[row.kind as keyof typeof ROLE] ?? "Owner"}
              label={row.title}
              claimed={row.claim_status === "claimed"}
              claimToken={tokens[i]}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
