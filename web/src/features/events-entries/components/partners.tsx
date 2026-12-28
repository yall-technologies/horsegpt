import { EventForm } from "@/components/events/event-form";
import { Field, Select } from "@/components/care/fields";
import { askPartnerAction } from "../actions/ask-partner";
import { answerPartnerAction } from "../actions/answer-partner";
import type { Partner } from "../data/event-more";
import type { CartHorse } from "../domain/entry-lines";
import { HorseFields } from "./horse-fields";

type MyTeamEntry = { id: string; label: string };
const ROLE: Record<string, string> = { header: "as the header", heeler: "as the heeler" };

export function Partners({ slug, terms, asks, entries, people, horses, rider }: {
  slug: string; terms: string | null; asks: Partner[]; entries: MyTeamEntry[]; people: { user_id: string; name: string }[]; horses: CartHorse[]; rider: string;
}) {
  const toMe = asks.filter((a) => a.to_me && a.status === "asked");
  if (!toMe.length && !entries.length) return null;
  return (
    <div className="grid gap-2">
      <h3>Team partners</h3>
      {toMe.map((a) => (
        <div key={a.id} className="grid gap-3 rounded-[14px] border border-gold-line bg-gold-soft p-4">
          <p className="font-semibold">{a.name} asked you to be their partner in {a.class_name} {ROLE[a.team_role ?? ""] ?? ""}</p>
          <EventForm action={answerPartnerAction} hidden={{ slug, id: a.id, yes: "1" }} submit="Say yes and enter">
            <div className="grid gap-3 md:grid-cols-3"><HorseFields id={`p-${a.id}`} horses={horses} rider={rider} /></div>
            {terms && <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="agree" value="1" className="h-5 w-5 accent-teal" />I read the entry rules above and agree</label>}
          </EventForm>
          <EventForm action={answerPartnerAction} hidden={{ slug, id: a.id, yes: "0" }} submit="I can't" variant="ghost" size="sm" inline />
        </div>
      ))}
      {entries.map((e) => {
        const mine = asks.filter((a) => a.entry_id === e.id && !a.to_me);
        const yes = mine.find((a) => a.status === "yes"), waiting = mine.find((a) => a.status === "asked");
        return (
          <div key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
            <p><strong>{e.label}: </strong>{yes ? `${yes.name} is your partner.` : waiting ? `Waiting for ${waiting.name} to answer.` : "No partner yet."}</p>
            {!yes && (people.length ? (
              <EventForm action={askPartnerAction} hidden={{ slug, entry: e.id }} submit={waiting ? "Ask someone else" : "Ask"} variant="secondary" size="sm">
                <Field label="Partner" htmlFor={`pt-${e.id}`} hint="People you follow, and people who follow you."><Select id={`pt-${e.id}`} name="to" defaultValue=""><option value="" disabled>Pick someone</option>{people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</Select></Field>
              </EventForm>
            ) : <p className="text-[15px] text-muted">Follow your partner on HorseGPT first, then ask them here. Or tell the office their name.</p>)}
          </div>
        );
      })}
    </div>
  );
}
