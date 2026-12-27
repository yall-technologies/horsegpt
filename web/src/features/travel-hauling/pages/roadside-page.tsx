import { AddContactForm, ShareLocation } from "@/components/travel/roadside";
import { Card, Icon } from "@core/ui";
import { emergencyContacts } from "@/lib/data/travel";
import { PlanBackLink } from "../components/plan-back-link";
import { RoadsideCardForm } from "../components/roadside-card-form";
import { TripFact } from "../components/trip-summary";
import { GUIDES, SERVICES } from "../config/roadside-guides";
import { roadsideCard, type RoadsideCard } from "../data/roadside";

const dial = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;

/** What to read out to the person on the phone, and the button that calls them. */
function PlanSummary({ card: c }: { card: RoadsideCard }) {
  return (
    <Card className="grid gap-1">
      <h2 className="text-[20px]">Your roadside card</h2>
      {c.plan_phone && <a href={dial(c.plan_phone)} className="btn btn-primary min-h-12 justify-self-start">Call {c.plan_name ?? "your roadside plan"}</a>}
      <TripFact label="Plan" value={[c.plan_name, c.plan_phone].filter(Boolean).join(", ")} />
      <TripFact label="Member number" value={c.plan_number} />
      <TripFact label="Rig" value={c.rig_words} />
      <TripFact label="Notes" value={c.notes} />
    </Card>
  );
}

export async function RoadsidePage() {
  const [contacts, card] = await Promise.all([emergencyContacts(), roadsideCard()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href="/travel" label="Travel" />
      <h1>Roadside help</h1>

      <a href="tel:911" className="flex min-h-16 items-center gap-3 rounded-[16px] bg-error px-5 py-3 text-[19px] font-bold text-white no-underline hover:text-white">
        <Icon name="alert" size={26} />
        <span>Call 911<span className="block text-[15px] font-semibold">If a person or horse is hurt, or you&rsquo;re in danger</span></span>
      </a>

      {card && <PlanSummary card={card} />}

      <section aria-labelledby="loc-h" className="grid gap-2">
        <h2 id="loc-h" className="text-[20px]">Tell someone where you are</h2>
        <ShareLocation />
      </section>

      <section aria-labelledby="contacts-h" className="grid gap-2">
        <h2 id="contacts-h" className="text-[20px]">Your emergency contacts</h2>
        {contacts.rows.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {contacts.rows.map((c) => (
              <li key={c.id}>
                <a href={dial(c.phone)} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-soft hover:text-ink">
                  <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-soft text-teal"><Icon name="user" size={20} /></span>
                  <span className="grid min-w-0"><span className="font-semibold long-text">Call {c.name}</span><span className="text-[15px] text-muted">{[c.relation, c.phone].filter(Boolean).join(" · ")}</span></span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{contacts.failed ? "Your contacts didn't load. Reload the page when you have signal." : "No emergency contacts saved yet. Add one now, before you need it."}</p>
        )}
        <AddContactForm />
      </section>

      <RoadsideCardForm card={card} />

      <section aria-labelledby="steps-h" className="grid gap-2">
        <h2 id="steps-h" className="text-[20px]">What to do, step by step</h2>
        {GUIDES.map((g, i) => (
          <details key={g.key} open={i === 0} className="rounded-[16px] border border-line bg-card px-4 py-2">
            <summary className="min-h-12 cursor-pointer content-center text-[17px] font-bold">{g.title}</summary>
            <ol className="mb-2 ml-5 mt-1 list-decimal space-y-2">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          </details>
        ))}
      </section>

      <section aria-labelledby="services-h" className="grid gap-2">
        <h2 id="services-h" className="text-[20px]">Roadside services for horse trailers</h2>
        <p className="text-muted">Regular car roadside plans often won&rsquo;t tow a loaded horse trailer. These services are made for it. You need a membership before you call.</p>
        <ul className="grid gap-1">
          {SERVICES.map((s) => (
            <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold">{s.name}<span className="sr-only"> (opens in a new tab)</span></a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
