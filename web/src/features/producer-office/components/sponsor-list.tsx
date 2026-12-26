import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { addEventSponsor } from "../actions/sponsor-add";
import { removeEventSponsor } from "../actions/sponsor-remove";
import type { OfficeSponsor } from "../data/sponsor-office";
import { givesLine } from "../domain/sponsor-rules";
import { Section, cardClass, linkClass, summaryClass } from "./section";
import { ClassAndGives } from "./sponsor-pickers";
import { RemoveTap } from "./sponsor-remove-tap";

export function SponsorList({ eventId, sponsors, failed, classes }: { eventId: string; sponsors: OfficeSponsor[]; failed: boolean; classes: { id: string; name: string }[] }) {
  const className = new Map(classes.map((c) => [c.id, c.name]));
  return (
    <Section id="event-sponsors" title="Your sponsors" sub="They show on the event page.">
      {failed ? <p role="alert">Sponsors can&apos;t be read right now.</p> : !sponsors.length ? <p className="text-muted">No sponsors listed yet.</p> : (
        <ul className="grid gap-2">
          {sponsors.map((s) => (
            <li key={s.id} className="grid gap-1 rounded-[12px] border border-line bg-card px-4 py-3">
              <p className="long-text"><strong>{s.name}</strong>{s.level ? ` · ${s.level}` : ""}{s.class_id && className.has(s.class_id) ? ` · ${className.get(s.class_id)}` : ""}</p>
              {givesLine(s.gives_for) && <p className="text-[15.5px]">{givesLine(s.gives_for)}</p>}
              {s.thanks_text && <p className="text-[15.5px] text-muted long-text">{s.thanks_text}</p>}
              {s.website && <p><a href={s.website} target="_blank" rel="noopener noreferrer" className={linkClass}>Website<span className="sr-only">: {s.name}</span></a></p>}
              <RemoveTap action={removeEventSponsor} hidden={{ event: eventId, id: s.id }} what={s.name} />
            </li>
          ))}
        </ul>
      )}
      <details className={cardClass}>
        <summary className={summaryClass}>Add a sponsor</summary>
        <OfficeForm action={addEventSponsor} hidden={{ event: eventId }} submit="Add sponsor" label="Add a sponsor">
          <Field label="Sponsor name" htmlFor="es-name"><TextInput id="es-name" name="name" required maxLength={120} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Level (optional)" htmlFor="es-level"><TextInput id="es-level" name="level" maxLength={40} placeholder="Gold" /></Field>
            <Field label="Website (optional)" htmlFor="es-site"><TextInput id="es-site" name="website" type="url" inputMode="url" placeholder="https://" /></Field>
          </div>
          <ClassAndGives idPrefix="es" classes={classes} />
          <Field label="Thank-you line (optional)" htmlFor="es-thanks"><TextInput id="es-thanks" name="thanks" maxLength={500} /></Field>
        </OfficeForm>
      </details>
    </Section>
  );
}
