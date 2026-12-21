import { Card, EntityChip, EntityShell } from "@core/ui";
import { loadHome } from "../services/load-home";
import { StableBookDesk } from "./stablebook-desk";

export async function PocketPanel() {
  const data = await loadHome();
  return (
    <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4 text-ink">
      <h2 className="text-ink">StableBook</h2>
      <p className="text-muted">Registered name stays locked. Barn name can change without rewriting papers.</p>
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
