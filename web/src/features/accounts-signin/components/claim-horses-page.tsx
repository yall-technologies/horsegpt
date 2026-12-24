import Link from "next/link";
import { Button, EmptyState, EntityChip, PageHeader } from "@core/ui";
import { TrackOnView, trackAttrs } from "@features/admin-support";
import { loadClaimCards } from "../services/load-claim-cards";
import { claimHorse } from "../actions/claim-horse";
import { claimAfterOtp } from "../actions/claim-after-otp";

export async function ClaimHorsesPage() {
  const cards = await loadClaimCards();
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-4 py-10">
      <PageHeader title="Claim Your Horses & Barn" sub="Matched from the preloaded horse records. One tap claims a horse. Stallion and contested claims go to the admin queue." />
      {cards.length === 0 ? (
        <EmptyState title="No matched horses yet" body="When public records match your name, they show here as cards you can claim." />
      ) : (
        <ul className="grid gap-3">
          {cards.map((card) => (
            <li key={card.animal_id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
              {card.claim_status === "claimed" ? <TrackOnView event="claim_finished" once={`claim:${card.animal_id}`} props={{ kind: "horse" }} /> : null}
              <EntityChip
                role="Horse"
                label={card.horse_name}
                claimed={card.claim_status === "claimed"}
              />
              <p className="text-[15px] text-muted">
                {[card.barn_name, card.sex, card.breed].filter(Boolean).join(" · ") || "Horse record"}
              </p>
              {card.route === "stallion" || card.route === "contested" ? (
                <p className="notice">This claim goes to the Admin Claims Queue for review.</p>
              ) : card.route === "probabilistic" ? (
                <p>Is this yours? Confirm within the member window.</p>
              ) : null}
              <form action={claimHorse} {...trackAttrs("claim_started", { kind: "horse" })}>
                <input type="hidden" name="animal_id" value={card.animal_id} />
                <input type="hidden" name="barn_name" value={card.barn_name ?? card.horse_name} />
                <Button type="submit" variant="primary">Claim Your Horses & Barn</Button>
              </form>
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
