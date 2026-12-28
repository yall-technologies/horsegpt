import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { loadMatches, type MatchFilters, type MatchMare } from "../services/load-match";
import { MatchCard } from "./match-card";

export async function MatchList({ mare, filters }: { mare: MatchMare; filters: MatchFilters }) {
  const m = await loadMatches(mare, filters);
  if (m.state === "error") return <ErrorState title="Stallions can't be read right now" body="Try again in a minute." />;
  if (!m.rows.length) {
    return <EmptyState icon="horse" title="No open stallions fit" body="Raise the fee, or clear the way of breeding or the state. A stallion with no fee listed is left out when you set one."
      action={{ label: "Start over", href: `/breeding/match?mare=${mare.id}` }} />;
  }
  return (
    <section aria-labelledby="mt-h" className="grid gap-3">
      <h2 id="mt-h" className="long-text">Stallions for {mare.name}</h2>
      {m.herProgramsFailed && <p role="alert" className="error-box">Her incentive programs couldn&apos;t be read, so they aren&apos;t compared. Try again in a minute.</p>}
      <ol className="grid gap-3">{m.rows.map((r) => <MatchCard key={r.stallion.animal_id} match={r} mare={mare} />)}</ol>
      <div className="grid gap-1 text-[15px] text-muted">
        <p className="font-semibold">How the order is worked out</p>
        <p>Stallions that list a program she is in, fit what you asked for, keep inbreeding at {m.coiLimit}% or less and have foals with published results come first. More than {m.coiLimit}% moves him down. What we don&apos;t know never counts for or against him. Nobody pays to be higher.</p>
        {m.fit > m.rows.length && <p>{m.fit} stallions fit. Pedigrees and results were checked for {m.rows.length}, picked by shared programs, fee and live foal guarantee, then by name.</p>}
        <p>Published results are the ones we hold, not every foal. Foal color testing isn&apos;t shown here, so ask the stallion&apos;s owner.</p>
      </div>
    </section>
  );
}
