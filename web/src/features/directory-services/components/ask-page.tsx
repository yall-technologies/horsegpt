import Link from "next/link";
import { Button } from "@core/ui/button";
import { SERVICE_KINDS } from "@/components/directory/kinds";
import { sendAsk } from "../actions/work-actions";
import { bizPage, myHorseNames } from "../data/pages";
import { bizSwitches } from "../data/switches";
import { bizTerms } from "../data/terms";
import { isId } from "../data/form";
import { askFor } from "../services/ask-for";
import { pickBusiness } from "../services/pick-business";
import { dayText } from "../domain/words";
import { BizForm } from "./biz-form";
import { AreaField, PhotoField, PickField, Pills, StateField, TextField, TickField } from "./fields";
import { BizFrame, Quiet, Row } from "./frame";
import { WhereAmI } from "./where-am-i";

type Q = { page?: string; add?: string; fits?: string; state?: string; day?: string; find?: string };
const [FIND_MAX, WHAT_MAX, DETAILS_MAX, WHEN_MAX, TOWN_MAX, NAMES_MAX] = [80, 120, 2000, 120, 80, 300];

/** One request, to the businesses picked or to every pro nearby who does that work. */
export async function AskPage({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams, on = await bizSwitches();
  const back = { href: "/directory", label: "Find a pro" };
  if (!on.quotes) return <BizFrame title="Ask for quotes" back={back}><Quiet>Asking for quotes is switched off right now. You can still message a business from its page.</Quiet></BizFrame>;
  const ids = [...new Set((q.page ?? "").split(",").filter(isId))];
  const [picked, terms, horses, found, day] = await Promise.all([askFor(ids), bizTerms(), myHorseNames(), pickBusiness((q.find ?? "").trim().slice(0, FIND_MAX), { listings: false }), q.day && ids[0] ? bizPage(ids[0]).then((p) => p?.days.find((d) => d.id === q.day) ?? null) : null]);
  const withPages = (list: string[]) => `/directory/ask?${new URLSearchParams({ page: list.join(","), fits: q.fits ?? "", state: q.state ?? "" })}`;
  const kind = picked[0]?.service_kind ?? q.fits ?? "";
  return (
    <BizFrame title="Ask for quotes" sub="Say what you need once. Each pro sends you a price, and you pick." back={back}>
      <section aria-labelledby="who-h" className="grid gap-2">
        <h2 id="who-h">Who gets it</h2>
        {picked.length > 0 ? (
          <ul className="grid gap-2">{picked.map((p) => <Row key={p.id} className="grid-cols-[1fr_auto] items-center"><strong className="long-text">{p.name}</strong>{!day && <Link href={withPages(ids.filter((x) => x !== p.id))} aria-label={`Take out ${p.name}`} className="inline-flex min-h-12 items-center font-semibold">Take out</Link>}</Row>)}</ul>
        ) : <p className="text-muted">Every pro nearby who does this work. Or pick the ones you want.</p>}
        {day ? <p className="notice">For their day on {dayText(day.day)}, {day.area}.</p> : (
          <form className="flex flex-wrap items-end gap-2" role="search"><input type="hidden" name="page" value={ids.join(",")} /><input type="hidden" name="fits" value={q.fits ?? ""} /><input type="hidden" name="state" value={q.state ?? ""} /><TextField label="Add a business by name" name="find" defaultValue={q.find} maxLength={FIND_MAX} className="min-w-0 flex-1" /><Button type="submit">Find</Button></form>
        )}
        {q.find && (found.length ? <ul className="grid gap-2" aria-label="Businesses to add">{found.filter((f) => f.page && !ids.includes(f.page)).map((f) => <Row key={f.key} className="grid-cols-[1fr_auto] items-center"><span className="long-text"><strong>{f.name}</strong> {f.where}</span><Link href={withPages([...ids, f.page ?? ""])} aria-label={`Add ${f.name}`} className="inline-flex min-h-12 items-center font-semibold">Add</Link></Row>)}</ul> : <Quiet>Nobody by that name takes requests here. Try part of the name.</Quiet>)}
      </section>
      <BizForm action={sendAsk} submit="Send my request" icon="send" hidden={{ travel_day: day?.id }} className="rounded-[16px] border border-line bg-card p-4 md:p-5">
        {ids.map((id) => <input key={id} type="hidden" name="pages" value={id} />)}
        <TextField label="What do you need?" name="what_for" required maxLength={WHAT_MAX} placeholder="Reset two horses" />
        <AreaField label="Tell them more" optional name="details" maxLength={DETAILS_MAX} placeholder="Anything that changes the price: how they behave, where they are, what they had last time" />
        <PickField label="Kind of pro" name="fits" options={SERVICE_KINDS} defaultValue={kind} any="Any kind" />
        <Pills legend="How soon" name="readiness" options={terms.choices("readiness")} picked={["this_month"]} single />
        <TextField label="Days or times that work" optional name="when_text" maxLength={WHEN_MAX} />
        <div className="grid gap-3 sm:grid-cols-2"><TextField label="Town" name="city" maxLength={TOWN_MAX} autoComplete="address-level2" required /><StateField defaultValue={q.state} /></div>
        <WhereAmI />
        {horses.length > 0 && <Pills legend="Which horses" name="horses" options={horses.map((h) => [h.id, h.name] as const)} picked={[]} hint="They see the name only. If you hire them, they can write up the visit for that horse." />}
        <TextField label={horses.length ? "Other horses" : "Horses"} optional name="horse_names" maxLength={NAMES_MAX} placeholder="Names, or how many" />
        <PhotoField hint="A photo of the feet, the trailer or the arena helps them price it." />
        {!day && <TickField name="open_to_all" label="Also ask every pro nearby who does this" hint="They see your first name, your town and what you wrote. Never your phone or address." defaultChecked={ids.length === 0} />}
      </BizForm>
    </BizFrame>
  );
}
