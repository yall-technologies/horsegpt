import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { ErrorState } from "@core/ui/error-state";
import { liveText } from "@core/policy/live";
import { awardDropAction } from "../actions/award-drop";
import { awardSaveAction } from "../actions/award-save";
import { awardChoices, awards, type AwardScope } from "../data/award-read";
import { listItems } from "../domain/setting-list";
import { AwardCard } from "./award-list";
import { Line, Section } from "./section";

/** The office's awards for an event or a series: what is recorded, and a form to record one. */
export async function AwardsPanel({ eventId, seriesId }: AwardScope) {
  const [r, types, choices] = await Promise.all([awards({ eventId, seriesId }), liveText("producer_award_types"), eventId ? awardChoices(eventId) : null]);
  const kinds = listItems(types);
  const scope: Record<string, string> = eventId ? { event: eventId } : { series: seriesId ?? "" };
  return (
    <Section id="awards" title="Awards" sub="Buckles, saddles, high points and more. Members see these.">
      {r.failed ? <ErrorState title="Awards can't be read right now" body="Try again in a minute." />
        : !r.rows.length ? <Line>No awards recorded yet.</Line>
        : (
          <ul className="grid gap-2 md:grid-cols-2">
            {r.rows.map((a) => (
              <li key={a.id}>
                <AwardCard a={a}>
                  <OfficeForm action={awardDropAction} hidden={{ ...scope, award: a.id }} variant="danger" size="sm" submit={<>Remove<span className="sr-only">: {a.title}, {a.winner_name}</span></>} />
                </AwardCard>
              </li>
            ))}
          </ul>
        )}
      <OfficeForm action={awardSaveAction} hidden={scope} submit="Save award" label="Record an award">
        <h3>Record an award</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Kind of award" htmlFor="aw-kind">
            <Select id="aw-kind" name="kind">{kinds.map((k) => <option key={k} value={k}>{k}</option>)}</Select>
          </Field>
          <Field label="Title" htmlFor="aw-title"><TextInput id="aw-title" name="title" required minLength={2} maxLength={120} placeholder="For example: Open 1D champion" /></Field>
        </div>
        {choices && choices.placed.length > 0 && (
          <Field label="Winner from the results" htmlFor="aw-result">
            <Select id="aw-result" name="result" defaultValue="">
              <option value="">Type the winner below</option>
              {choices.placed.map((p) => <option key={p.id} value={p.id}>{[p.classes?.name, p.division, `#${p.place}`, p.rider_name, p.horse_name].filter(Boolean).join(" · ")}</option>)}
            </Select>
          </Field>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Winner's name" htmlFor="aw-who"><TextInput id="aw-who" name="winner_name" maxLength={120} autoComplete="off" /></Field>
          <Field label="Horse (optional)" htmlFor="aw-horse"><TextInput id="aw-horse" name="winner_horse" maxLength={120} autoComplete="off" /></Field>
        </div>
        {choices && choices.sponsors.length > 0 && (
          <Field label="Sponsor who gives it (optional)" htmlFor="aw-sponsor">
            <Select id="aw-sponsor" name="sponsor" defaultValue="">
              <option value="">No sponsor</option>
              {choices.sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Note (optional)" htmlFor="aw-note"><TextInput id="aw-note" name="note" maxLength={500} /></Field>
      </OfficeForm>
    </Section>
  );
}
