import { EntityChip } from "@core/ui";
import { searchPages } from "../services/search-pages";
import { ClaimInviteButton } from "./claim-invite-button";

const ROLE = { person: "Owner", business: "Producer", ranch: "Producer", horse: "Horse" } as const;

export async function DirectoryChips({ q }: { q: string }) {
  const rows = await searchPages(q);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="shadow-h" className="mb-4 grid gap-2">
      <h2 id="shadow-h">Public horse and barn pages</h2>
      <ul className="grid gap-2">
        {rows.map((row) => (
          <li key={row.id} className="grid gap-1">
            <EntityChip
              role={ROLE[row.kind as keyof typeof ROLE] ?? "Owner"}
              label={row.title}
              claimed={row.claim_status === "claimed"}
            />
            {row.claim_status === "claimed" ? null : <ClaimInviteButton entity={row.entity_uuid} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
