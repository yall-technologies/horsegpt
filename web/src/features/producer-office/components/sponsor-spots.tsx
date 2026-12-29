import { money } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { dropSponsorSpot } from "../actions/sponsor-slot-drop";
import type { Spot } from "../data/sponsor-office";
import { SPOT_WORDS } from "../domain/sponsor-rules";
import { Section, cardClass, summaryClass } from "./section";
import { RemoveTap } from "./sponsor-remove-tap";
import { SpotForm } from "./sponsor-spot-form";

export function SponsorSpots({ eventId, spots, failed, kinds, classes }: { eventId: string; spots: Spot[]; failed: boolean; kinds: string[]; classes: { id: string; name: string }[] }) {
  return (
    <Section id="sponsor-spots" title="Spots you are offering" sub="Members can ask for an open spot once the event is published.">
      {failed ? <p role="alert">Spots can&apos;t be read right now.</p> : !spots.length ? <p className="text-muted">No spots yet.</p> : (
        <ul className="grid gap-2">
          {spots.map((s) => (
            <li key={s.id} className={cardClass}>
              <p className="flex flex-wrap items-center gap-2 long-text"><strong>{s.title}</strong><Badge tone={s.status === "taken" ? "ok" : "neutral"}>{SPOT_WORDS[s.status]}</Badge></p>
              <p className="text-[15.5px]">{s.kind}{Number(s.price_cents) ? ` · ${money(s.price_cents)}` : ""}</p>
              <details>
                <summary className={summaryClass}>Change<span className="sr-only">: {s.title}</span></summary>
                <SpotForm eventId={eventId} kinds={kinds} classes={classes} spot={s} />
              </details>
              {s.status !== "taken" && <RemoveTap action={dropSponsorSpot} hidden={{ event: eventId, id: s.id }} what={s.title} />}
            </li>
          ))}
        </ul>
      )}
      <details className={cardClass}>
        <summary className={summaryClass}>Add a spot</summary>
        <SpotForm eventId={eventId} kinds={kinds} classes={classes} />
      </details>
    </Section>
  );
}
