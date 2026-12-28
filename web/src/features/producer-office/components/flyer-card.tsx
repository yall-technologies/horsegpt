import { eventForOffice } from "@/lib/data/producer";
import { ButtonLink } from "@core/ui/button";
import { CopyButton } from "@core/ui/copy-button";
import { ErrorState } from "@core/ui/error-state";
import { flyerFacts } from "../data/flyer-read";
import { Section, cardClass } from "./section";

export function FlyerMissing({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3 text-ink print:hidden">
      <p className="font-semibold">Still missing from your flyer:</p>
      <ul className="list-disc pl-5">{items.map((m) => <li key={m}>{m}</li>)}</ul>
    </div>
  );
}

/** The flyer box on an event's office screen. */
export async function FlyerCard({ eventId }: { eventId: string }) {
  const a = await eventForOffice(eventId);
  if (a === "error") return <ErrorState title="The flyer can't be read right now" body="Try again in a minute." />;
  if (!a) return null;
  const f = await flyerFacts(a.event);
  return (
    <Section id="flyer" title="Flyer" sub="One page, made from your event's details.">
      {f.failed ? <ErrorState title="The flyer can't be read right now" body="Try again in a minute." /> : (
        <div className={cardClass}>
          <FlyerMissing items={f.missing} />
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/print/flyer/${eventId}`} variant="primary" icon="doc">Print or save as PDF</ButtonLink>
            {f.published && <CopyButton path={f.path} label="Copy event link" />}
          </div>
        </div>
      )}
    </Section>
  );
}
