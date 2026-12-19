import { CopyField } from "@/components/barn/copy-field";
import { lentCardAction } from "../actions/lent-card-action";
import { LENT_NOTE_MAX, LENT_SHOWS, PHONE_MAX, WHO_MAX, endsWords } from "../domain/access-words";
import type { LentCard } from "../services/access-reads";

const OPENS_SHOWN = 3;

// S12 "Lend card": lend the horse's card to a member (@name) or as a link (a hauler, a clinic) until an end date,
// pick what it shows, end it early, and see every open.
export function LentCardPanel({ horse, back, cards, days, most, newLink, now }: { horse: string; back: string; cards: LentCard[]; days: number; most: number; newLink: string | null; now: Date }) {
  const hid = <><input type="hidden" name="horse" value={horse} /><input type="hidden" name="back" value={back} /></>;
  return (
    <section id="lend" aria-labelledby="lend-h" className="grid gap-3">
      <h2 id="lend-h">Lend the horse&rsquo;s card</h2>
      <p className="text-muted">For a hauler, a clinic or a new barn. It stops by itself at the end date, and you see every time it&rsquo;s opened.</p>
      {newLink && <CopyField label="Card link" value={newLink} />}
      <form action={lentCardAction} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        {hid}<input type="hidden" name="tool" value="lend" />
        <div className="grid gap-1"><label htmlFor="lend-who" className="font-semibold">Who it&rsquo;s for</label>
          <input id="lend-who" name="who" maxLength={WHO_MAX} autoComplete="off" placeholder="@name, or a word like Hauler" className="input" />
          <span className="text-[14px] text-muted">An @name opens only for that member. Anything else makes a link anyone with it can open.</span></div>
        <div className="grid gap-1"><label htmlFor="lend-days" className="font-semibold">Days</label>
          <input id="lend-days" name="days" type="number" inputMode="numeric" min={1} max={most} defaultValue={days} className="input min-h-12 max-w-[140px]" /></div>
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-semibold">What the card shows</legend>
          <p className="text-[15px] text-muted">Always: name, breed, colour and markings.</p>
          {LENT_SHOWS.map(([k, label]) => (
            <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="shows" value={k} className="h-5 w-5" />{label}</label>
          ))}
        </fieldset>
        <div className="grid gap-1"><label htmlFor="lend-phone" className="font-semibold">Phone to call (if ticked)</label>
          <input id="lend-phone" name="phone" type="tel" maxLength={PHONE_MAX} autoComplete="tel" className="input min-h-12" /></div>
        <div className="grid gap-1"><label htmlFor="lend-notes" className="font-semibold">Note (if ticked)</label>
          <textarea id="lend-notes" name="notes" rows={2} maxLength={LENT_NOTE_MAX} className="input" /></div>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start max-md:w-full">Lend card</button>
      </form>
      {cards.length > 0 && (
        <ul aria-label="Lent cards" className="grid gap-2">
          {cards.map((c) => (
            <li key={c.id} className="grid gap-1 rounded-[16px] border border-line bg-card px-4 py-3">
              <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.to_label ?? "Link"}</span>
                <span className="text-[14px] text-muted">{endsWords(c.ends_at, c.ended_at, now)} · opened {c.opens.length} {c.opens.length === 1 ? "time" : "times"}</span></span>
              {c.opens.length > 0 && <span className="text-[14px] text-muted">Last: {c.opens.slice(0, OPENS_SHOWN).map((o) => `${o.by ?? "Visitor"} ${new Date(o.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`).join(", ")}</span>}
              {c.open && (
                <form action={lentCardAction}>{hid}<input type="hidden" name="tool" value="end" /><input type="hidden" name="card" value={c.id} />
                  <button type="submit" className="btn btn-secondary min-h-11">End now</button></form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
