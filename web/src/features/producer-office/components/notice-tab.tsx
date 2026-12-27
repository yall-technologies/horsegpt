import { Field, Select, TextArea } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { safeTz } from "@/lib/care-dates";
import { eventClasses, eventForOffice } from "@/lib/data/producer";
import { whenIn } from "@/lib/producer-core";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { sendNotice } from "../actions/notice-send";
import { noticeHistory } from "../data/notice-history";
import { AUDIENCES, NOTICE_LETTERS, audienceWords } from "../domain/notice-audience";
import { Section, cardClass } from "./section";

/** The office's Notices tab: send a short notice in the app, and see what was sent. */
export async function NoticesTab({ eventId }: { eventId: string }) {
  const [on, a] = await Promise.all([readLiveFlag("producer_blasts"), eventForOffice(eventId)]);
  if (!on) return <p className="text-muted">Notices are switched off right now.</p>;
  if (!a || a === "error") return <p role="alert">Notices can&apos;t be read right now.</p>;
  const [classes, history, numbers] = await Promise.all([eventClasses(eventId), noticeHistory(eventId), liveNumbers(["producer_blasts_per_day"])]);
  const tz = safeTz(a.event.timezone ?? (await getTz()));
  const className = new Map(classes.rows.map((c) => [c.id, c.name]));
  return (
    <div className="grid gap-8">
      {a.canRun && (
        <Section id="send-notice" title="Send a notice" sub="It shows in the app, and by email for people who turned event emails on. It never goes by text.">
          <div className={cardClass}>
            <p className="text-[15.5px]">What goes to a child also goes to their linked parent.</p>
            <p className="text-[15.5px]"><span>Notices you can send in a day:</span> {numbers.producer_blasts_per_day}</p>
            <OfficeForm action={sendNotice} hidden={{ event: eventId }} submit="Send notice" label="Send a notice">
              <Field label="Who gets it" htmlFor="notice-who">
                <Select id="notice-who" name="who" defaultValue="entered">
                  {AUDIENCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  {classes.rows.length > 0 && <optgroup label="One class">{classes.rows.map((c) => <option key={c.id} value={`class:${c.id}`}>{c.name}</option>)}</optgroup>}
                </Select>
              </Field>
              <Field label="Notice" htmlFor="notice-body" hint="300 letters at most."><TextArea id="notice-body" name="body" required minLength={2} maxLength={NOTICE_LETTERS} aria-describedby="notice-body-hint" /></Field>
            </OfficeForm>
          </div>
        </Section>
      )}
      <Section id="sent-notices" title="Sent">
        {history.failed ? <p role="alert">The list can&apos;t be read right now.</p> : !history.rows.length ? <p className="text-muted">No notices sent yet.</p> : (
          <ul className="grid gap-2">
            {history.rows.map((b) => (
              <li key={b.id} className={cardClass}>
                <p className="whitespace-pre-line long-text">{b.body}</p>
                <p className="text-[15px] text-muted">
                  <span className="num">{whenIn(b.created_at, tz)}</span> · <span>{audienceWords(b.audience, b.class_id ? className.get(b.class_id) ?? null : null)}</span> · <span>Got it:</span> <span className="num">{b.sent_to}</span>
                  {b.parent_copies > 0 && <> · <span>Children, parents sent a copy:</span> <span className="num">{b.parent_copies}</span></>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
