import { Photo } from "@core/ui/photo";
import { addPhotos } from "../actions/add-photos";
import { saveDay } from "../actions/save-day";
import { saveDeal } from "../actions/save-deal";
import { savePaper } from "../actions/save-paper";
import { savePlace } from "../actions/save-place";
import { saveService } from "../actions/save-service";
import { takeOff } from "../actions/take-off";
import type { BizTerms } from "../data/terms";
import type { BizDeal, BizPage, BizPaper, BizPlace, BizService } from "../domain/types";
import { dayText, placeText, rateText } from "../domain/words";
import { BizForm } from "./biz-form";
import { EditItems } from "./edit-items";
import { AreaField, PhotoField, PickField, StateField, TextField } from "./fields";
import { Part } from "./frame";

const [NAME_MAX, TEXT_MAX, SHORT, CENTS] = [120, 1000, 80, 100];
const TWO = "grid gap-3 sm:grid-cols-2";
const dollars = (cents: number | null | undefined) => (cents == null ? "" : String(cents / CENTS));
const after = (x: unknown) => (x ? "keep" as const : "clear" as const);

/** Everything on the page that comes in a list: prices, photos, travel days, deals, papers and other places. */
export function EditLists({ p, kind, terms, on }: { p: BizPage; kind: string | null; terms: BizTerms; on: { days: boolean; deals: boolean } }) {
  const names = terms.of("service", kind).map((t) => t.label);
  const service = (s?: BizService) => (
    <BizForm action={saveService} submit={s ? "Save changes" : "Add it"} hidden={{ page: p.id, id: s?.id }} after={after(s)}>
      <TextField label="Service" name="name" required maxLength={NAME_MAX} list="service-names" defaultValue={s?.name} />
      <div className="grid gap-3 sm:grid-cols-3"><TextField label="Price ($)" optional name="price" inputMode="decimal" defaultValue={dollars(s?.price_cents)} /><TextField label="Up to ($)" optional name="price_to" inputMode="decimal" defaultValue={dollars(s?.price_to_cents)} /><PickField label="Priced" name="unit" options={terms.choices("unit")} any="Just the price" defaultValue={s?.unit ?? ""} /></div>
      <AreaField label="What's included" optional name="details" rows={2} maxLength={TEXT_MAX} defaultValue={s?.details ?? ""} />
      {p.offers.length > 0 && <PickField label="Book button goes to" name="offer" options={p.offers.map((o) => [o.id, o.title] as const)} any="No book button" defaultValue={s?.offer_id ?? ""} />}
    </BizForm>
  );
  const place = (x?: BizPlace) => <BizForm action={savePlace} submit={x ? "Save changes" : "Add it"} hidden={{ page: p.id, id: x?.id }} after={after(x)}><div className={TWO}><TextField label="Name" name="label" required maxLength={SHORT} defaultValue={x?.label} placeholder="Second barn" /><TextField label="Phone" optional name="phone" type="tel" defaultValue={x?.phone ?? ""} /></div><TextField label="Address" optional name="address" maxLength={300} defaultValue={x?.address ?? ""} /><div className={TWO}><TextField label="Town" optional name="city" maxLength={SHORT} defaultValue={x?.city ?? ""} /><StateField optional defaultValue={x?.state} /></div></BizForm>;
  const paper = (x?: BizPaper) => <BizForm action={savePaper} submit={x ? "Save changes" : "Add it"} hidden={{ page: p.id, id: x?.id }} after={after(x)}><div className={TWO}><PickField label="Kind" name="kind" options={terms.choices("credential")} defaultValue={x?.kind} /><TextField label="Name on it" name="name" required maxLength={NAME_MAX} defaultValue={x?.name} placeholder="Certified Farrier" /><TextField label="Who gave it" optional name="issuer" maxLength={NAME_MAX} defaultValue={x?.issuer ?? ""} /><TextField label="Number" optional name="number" maxLength={SHORT} defaultValue={x?.number ?? ""} hint="Only you and our staff see it. With a number, staff can check it." /><TextField label="Runs out" optional name="runs_out" type="date" defaultValue={x?.runs_out ?? ""} /></div></BizForm>;
  const deal = (x?: BizDeal) => <BizForm action={saveDeal} submit={x ? "Save changes" : "Add it"} hidden={{ page: p.id, id: x?.id }} after={after(x)}><div className={TWO}><TextField label="Deal" name="title" required maxLength={NAME_MAX} defaultValue={x?.title} placeholder="First lesson half price" /><TextField label="Last day" name="ends_on" type="date" required defaultValue={x?.ends_on} /></div><AreaField label="Details" optional name="details" rows={2} maxLength={TEXT_MAX} defaultValue={x?.details ?? ""} /></BizForm>;
  return (
    <>
      <datalist id="service-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <Part id="services" title="Services and prices" sub="People pick a business that shows its prices."><EditItems page={p.id} kind="service" addLabel="Add a service" add={service()} items={p.services.map((s) => ({ id: s.id, title: s.name, under: rateText(s, (u) => terms.label("unit", u)) ?? "No price shown", form: service(s) }))} /></Part>
      <Part id="photos" title="Photos of your work">
        {p.photos.length > 0 && <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{p.photos.map((x) => <li key={x.id} className="grid content-start gap-1"><Photo src={x.url} alt={x.caption ?? "Photo on your page"} className="aspect-[4/3] w-full rounded-[12px] border border-line object-cover" />{x.caption && <p className="text-[15px] long-text">{x.caption}</p>}<BizForm action={takeOff} submit="Take it off" sure="Tap again" hidden={{ page: p.id, kind: "photo", id: x.id }} variant="ghost" size="sm" after="done" /></li>)}</ul>}
        <BizForm action={addPhotos} submit="Add photos" hidden={{ page: p.id }} variant="secondary" after="clear"><PhotoField /><TextField label="Say what it shows" optional name="caption" maxLength={200} /></BizForm>
      </Part>
      {on.days && <Part id="travel" title="Travel days" sub="Tell people when you're coming to their area. They ask for a spot and you fill the day."><EditItems page={p.id} kind="day" addLabel="Add a travel day" items={p.days.map((d) => ({ id: d.id, title: `${dayText(d.day)}, ${d.area}`, under: [d.spots && `${d.asked} of ${d.spots} spots asked for`, d.note].filter(Boolean).join(" · ") }))} add={<BizForm action={saveDay} submit="Add it" hidden={{ page: p.id }} after="clear"><div className={TWO}><TextField label="Day" name="day" type="date" required /><TextField label="Spots" optional name="spots" inputMode="numeric" /><TextField label="Where" name="area" required maxLength={NAME_MAX} placeholder="Weatherford and Granbury" /><StateField optional /></div><TextField label="Note" optional name="note" maxLength={200} /></BizForm>} /></Part>}
      {on.deals && <Part id="deals" title="Deals"><EditItems page={p.id} kind="deal" addLabel="Add a deal" add={deal()} items={p.deals.map((d) => ({ id: d.id, title: d.title, under: `Through ${dayText(d.ends_on)}`, form: deal(d) }))} /></Part>}
      <Part id="papers" title="Licenses and certificates" sub="We remind you before one runs out."><EditItems page={p.id} kind="paper" addLabel="Add one" add={paper()} items={p.papers.map((x) => ({ id: x.id, title: x.name, under: [x.checked ? "Checked by HorseGPT" : "Not checked yet", x.runs_out && `runs out ${dayText(x.runs_out)}`].filter(Boolean).join(" · "), form: paper(x) }))} /></Part>
      <Part id="places" title="Other places you work from"><EditItems page={p.id} kind="place" addLabel="Add a place" add={place()} items={p.places.map((x) => ({ id: x.id, title: x.label, under: placeText(x), form: place(x) }))} /></Part>
    </>
  );
}
