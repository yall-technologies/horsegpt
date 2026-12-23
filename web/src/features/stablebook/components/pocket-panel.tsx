import { Card, EntityChip, EntityShell } from "@core/ui";
import { loadHome } from "../services/load-home";
import { StableBookDesk } from "./stablebook-desk";

export async function PocketPanel() {
  const data = await loadHome();
  return (
    <section className="grid gap-3 text-ink">
      <h2>Names, owners and shares</h2>
      <p className="text-muted">The registered name stays as it is on the papers. Change the barn name any time.</p>
      {data.animalUuid ? (
        <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
          claimed={data.claimed} claimToken={data.claimToken}>
          {data.sire ? <EntityChip role="Sire" label={data.sire} claimed={false} /> : null}
          {data.dam ? <EntityChip role="Dam" label={data.dam} claimed={false} /> : null}
        </EntityShell>
      ) : (
        <Card>Add a horse to open StableBook.</Card>
      )}
      <StableBookDesk />
    </section>
  );
}
