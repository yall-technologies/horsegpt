import { OfficeForm } from "@/components/producer/office-form";
import { money } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { answerSponsorAsk } from "../actions/sponsor-answer";
import type { Ask, Spot } from "../data/sponsor-office";
import { canAddMoney } from "../domain/sponsor-rules";
import { Section, cardClass, linkClass } from "./section";

export function SponsorAsks({ eventId, asks, failed, spots }: { eventId: string; asks: Ask[]; failed: boolean; spots: Spot[] }) {
  const spotOf = new Map(spots.map((s) => [s.id, s]));
  return (
    <Section id="sponsor-asks" title="People asking">
      {failed ? <p role="alert">The requests can&apos;t be read right now.</p> : !asks.length ? <p className="text-muted">Nobody has asked yet.</p> : (
        <ul className="grid gap-2">
          {asks.map((a) => {
            const spot = spotOf.get(a.slot_id);
            return (
              <li key={a.id} className={cardClass}>
                <p className="long-text"><strong>{a.business_name}</strong> · {a.title}</p>
                {a.who && <p className="text-[15.5px]"><span>Asked by</span> {a.who}</p>}
                {a.note && <p className="text-[15.5px] long-text">{a.note}</p>}
                {a.website && <p><a href={a.website} target="_blank" rel="noopener noreferrer" className={linkClass}>Website<span className="sr-only">: {a.business_name}</span></a></p>}
                {a.status !== "open" ? <p><Badge tone={a.status === "yes" ? "ok" : "neutral"}>{a.status === "yes" ? "You said yes" : "You said no"}</Badge></p> : (
                  <div className="grid gap-2">
                    <OfficeForm action={answerSponsorAsk} hidden={{ event: eventId, id: a.id, answer: "yes" }} reset={false} label={`Say yes to ${a.business_name}`} submit={<>Yes<span className="sr-only">: {a.business_name}</span></>}>
                      {spot && canAddMoney(spot) && (
                        <label className="flex min-h-11 items-center gap-3">
                          <input type="checkbox" name="add_money" className="h-6 w-6 shrink-0 accent-teal" />
                          <span><span>Add this money to the class&apos;s added money</span> ({money(spot.price_cents)})</span>
                        </label>
                      )}
                    </OfficeForm>
                    <OfficeForm action={answerSponsorAsk} hidden={{ event: eventId, id: a.id, answer: "no" }} variant="secondary" reset={false} label={`Say no to ${a.business_name}`} submit={<>No<span className="sr-only">: {a.business_name}</span></>} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
