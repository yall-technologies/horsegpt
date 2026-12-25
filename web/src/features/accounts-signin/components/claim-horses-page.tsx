import Link from "next/link";
import { Button, EmptyState, EntityChip, PageHeader } from "@core/ui";
import { TrackOnView, trackAttrs } from "@features/admin-support";
import { loadClaimCards } from "../services/load-claim-cards";
import { waitingClaims } from "../services/waiting-claims";
import { CLAIM_RESULTS } from "../config/claim-results";
import { claimHorse } from "../actions/claim-horse";
import { claimAfterOtp } from "../actions/claim-after-otp";

export async function ClaimHorsesPage({ searchParams }: { searchParams: Promise<{ claim?: string }> }) {
  const [cards, waiting, { claim }] = await Promise.all([loadClaimCards(), waitingClaims(), searchParams]);
  const result = claim ? CLAIM_RESULTS[claim] : undefined;
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-4 py-10">
      <PageHeader title="Claim Your Horses & Barn" sub="Matched from the preloaded horse records. Claim yours here. If we aren't sure it's your horse, a person checks first." />
      {result && <p role={result.good ? "status" : "alert"} className={result.good ? "notice" : "error-box"}>{result.text}</p>}
      {cards.length === 0 ? (
        <EmptyState title="No matched horses yet" body="When public records match your name, they show here as cards you can claim." />
      ) : (
        <ul className="grid gap-3">
          {cards.map((card) => (
            <li key={card.animal_id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
              {card.claim_status === "claimed" || waiting.has(card.animal_id) ? <TrackOnView event="claim_finished" once={`claim:${card.animal_id}`} props={{ kind: "horse" }} /> : null}
              <EntityChip
                role="Horse"
                label={card.horse_name}
                claimed={card.claim_status === "claimed"}
              />
              <p className="text-[15px] text-muted">
                {[card.barn_name, card.sex, card.breed].filter(Boolean).join(" · ") || "Horse record"}
              </p>
              {waiting.has(card.animal_id) ? (
                <p className="notice">Your claim is waiting for HorseGPT staff.</p>
              ) : (
                <form action={claimHorse} {...trackAttrs("claim_started", { kind: "horse" })}>
                  <input type="hidden" name="animal_id" value={card.animal_id} />
                  <input type="hidden" name="barn_name" value={card.barn_name ?? card.horse_name} />
                  <Button type="submit" variant="primary">Claim this horse</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <form action={claimAfterOtp}>
        <Button type="submit" variant="secondary">Refresh matches</Button>
      </form>
      <p><Link className="tap-link" href="/setup">Back to setup</Link></p>
    </section>
  );
}
