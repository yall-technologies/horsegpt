import type { ListablePage } from "@/lib/data/directory";
import { ListingForm } from "@/components/directory/listing-form";
import { proposeWord } from "../actions/propose-word";
import { saveBasics } from "../actions/save-basics";
import { saveContact } from "../actions/save-contact";
import type { BizTerms } from "../data/terms";
import type { BizPage } from "../domain/types";
import { ACCEPTING, FACTS } from "../domain/words";
import { BizForm } from "./biz-form";
import { PickField, Pills, TextField, TickField } from "./fields";
import { Fold, Part } from "./frame";
import { HoursForm } from "./hours-form";

const [NOTE_MAX, WORD_MAX] = [200, 60];
const WORD_LISTS: [string, string][] = [["category", "Kind of business"], ["tag", "Something about you"], ["service", "A service"]];
/** What the business is, whether it takes clients, how to reach it and when it's open. */
export function EditBasics({ p, kind, listing, terms }: { p: BizPage; kind: string | null; listing: ListablePage | null; terms: BizTerms }) {
  return (
    <>
      {listing && <Part id="find" title="In Find a pro" sub="What you do and where. This decides who finds you."><ListingForm page={listing} /></Part>}
      <Part id="basics" title="About your business">
        <BizForm action={saveBasics} submit="Save" hidden={{ page: p.id }}>
          <Pills legend="Are you taking clients?" name="accepting" single options={Object.entries(ACCEPTING).map(([k, v]) => [k, v.label] as const)} picked={p.accepting ? [p.accepting] : []} />
          <TextField label="A word about that" optional name="accepting_note" maxLength={NOTE_MAX} defaultValue={p.accepting_note ?? ""} placeholder="Opening 3 spots in March" />
          <TickField name="takes_quotes" label="Let people ask you for quotes" defaultChecked={p.takes_quotes} />
          <Pills legend="What kind of business" name="categories" options={terms.choices("category", kind)} picked={p.categories} />
          <Fold title={`What people should know (${p.tags.length} picked)`}><Pills legend="Pick what fits you" name="tags" options={terms.choices("tag", kind)} picked={p.tags} /></Fold>
          <Pills legend="How you take payment" name="pays" options={terms.choices("pay")} picked={p.pays} />
          <TextField label="In business since" optional name="since_year" inputMode="numeric" maxLength={4} defaultValue={p.since_year ?? ""} placeholder="2009" />
          <TickField name="closed" label="Closed for good" hint="Your page stays but shows it's closed, and nobody can ask for work." defaultChecked={p.closed} />
        </BizForm>
        <Fold title="A word is missing"><BizForm action={proposeWord} submit="Add it" after="clear"><PickField label="Where does it go?" name="list" options={WORD_LISTS} /><TextField label="The word" name="label" required maxLength={WORD_MAX} placeholder="Therapeutic shoeing" /></BizForm></Fold>
      </Part>
      <Part id="contact" title="How to reach you">
        <BizForm action={saveContact} submit="Save" hidden={{ page: p.id }}>
          <div className="grid gap-3 sm:grid-cols-2"><TextField label="Phone" optional name="phone" type="tel" defaultValue={p.phone ?? ""} /><TextField label="Email" optional name="email" type="email" defaultValue={p.email ?? ""} /></div>
          <TextField label="Address" optional name="address" maxLength={300} defaultValue={p.address ?? ""} hint="Leave it empty if you go to your clients. If you travel, it never shows." />
          <TickField name="comes_to_you" label="I travel to my clients" defaultChecked={p.comes_to_you} />
          <div className="grid gap-3 sm:grid-cols-2"><TextField label="How far, in miles" optional name="area_miles" inputMode="numeric" defaultValue={p.area_miles ?? ""} /><TextField label="Where you go" optional name="area_note" maxLength={NOTE_MAX} defaultValue={p.area_note ?? ""} placeholder="Parker and Hood counties" /></div>
          <Pills legend="Keep off my page" name="hidden_facts" options={FACTS} picked={p.hidden_facts} hint="Facts from the public directory you don't want shown." />
        </BizForm>
      </Part>
      <Part id="hours" title="Hours"><HoursForm page={p.id} hours={p.hours} tz={p.tz} note={p.hours_note} /></Part>
    </>
  );
}
