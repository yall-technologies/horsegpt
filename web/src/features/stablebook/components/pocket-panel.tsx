import { Card, EntityChip, EntityShell } from "@core/ui";
import { displayName } from "../domain/names";
import { loadHome } from "../services/load-home";

export async function PocketPanel() {
  const data = await loadHome();
  const title = displayName({ registered: data.title, barn: data.rows[0]?.label ?? null });
  return (
    <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4 text-ink">
      <h2 className="text-ink">StableBook</h2>
      <p className="text-muted">Registered name stays locked. Barn name can change without rewriting papers.</p>
      <EntityShell entityType="animal" entityUuid={data.animalUuid} title={data.title} role="Horse"
        claimed={data.claimed} claimToken={data.claimToken}>
        <EntityChip role="Sire" label="Sire stub" claimed={false} claimToken="sire-invite" />
        <EntityChip role="Dam" label="Dam stub" claimed={false} claimToken="dam-invite" />
      </EntityShell>
      <Card>DNA papers: UC Davis VGL price comes from the price table, then PDF papers land on the horse.</Card>
      <p className="text-ink">{title}</p>
    </section>
  );
}
