import type { Metadata } from "next";
import Link from "next/link";
import { shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { inBook } from "@features/money";
import { pickBook } from "@features/money/server";
import { removeCrewRow } from "../actions/remove";
import { loadHousing, type HomeRow, type NamedStay } from "../services/load-housing";
import { Name, Row } from "./bits";
import { HousingForm, StayForm } from "./housing-forms";
import { CrewSwitch, NoPay, PartFailed, Shell, type AskedBook } from "./shell";

export const housingMetadata: Metadata = { title: "Crew housing" };
function Stay({ s, today, person }: { s: NamedStay; today: string; person: string }) {
  return (
    <li className="grid gap-2 border-t border-line pt-3">
      <p className="min-w-0"><Link href={person} className="inline-flex min-h-11 items-center font-semibold underline"><Name>{s.money_crew?.name}</Name></Link>
        <span className="block text-[15px] text-muted">{facts(`${s.from_on > today ? "Moves in" : "Since"} ${shortDate(s.from_on, today)}`, s.to_on && `until ${shortDate(s.to_on, today)}`, s.charge_cents > 0 ? `${dollars(s.charge_cents)} a month` : "Free")}</span></p>
      <MoreBox key={`${s.from_on}${s.to_on}${s.charge_cents}`} title="Change, or they moved out"><div className="grid gap-4"><StayForm home={s.housing_id} s={s} today={today} />
        <SureForm action={removeCrewRow} hidden={{ id: s.id, what: "stay" }} label="Remove, it was a mistake" sure="Tap again to remove it" /></div></MoreBox>
    </li>
  );
}
function Home({ h, today, crew, link }: { h: HomeRow; today: string; crew: { id: string; name: string }[]; link: (id: string) => string }) {
  const { home, now, past, free } = h, inside = new Set(now.map((s) => s.crew_id)), others = crew.filter((c) => !inside.has(c.id));
  return (
    <Row>
      <h2><Name>{home.name}</Name></h2>
      <p className="text-[15px] text-muted">{facts(home.beds === 1 ? "Sleeps 1" : `Sleeps ${home.beds}`, free > 0 ? (free === 1 ? "1 bed free" : `${free} beds free`) : free === 0 ? "Full" : "More people than beds", home.inspected_on ? `inspected ${shortDate(home.inspected_on, today)}` : "No inspection written down")}</p>
      {home.notes && <p className="long-text whitespace-pre-line" data-no-translate>{home.notes}</p>}
      {now.length > 0 && <ul className="grid gap-3">{now.map((s) => <Stay key={s.id} s={s} today={today} person={link(s.crew_id)} />)}</ul>}
      {others.length > 0 && <MoreBox key={`in-${now.length}`} title="Somebody moves in"><StayForm home={home.id} crew={others} today={today} /></MoreBox>}
      {past.length > 0 && <MoreBox title="Lived here before" count={past.length}><ul className="grid gap-3">{past.map((s) => <Stay key={s.id} s={s} today={today} person={link(s.crew_id)} />)}</ul></MoreBox>}
      <MoreBox key={`${home.name}${home.beds}${home.inspected_on}${home.notes}`} title="Change this place"><div className="grid gap-4"><HousingForm h={home} barnId={null} />
        <SureForm action={removeCrewRow} hidden={{ id: home.id, what: "housing" }} label="Delete this place and who lived there" sure="Tap again to delete it" /></div></MoreBox>
    </Row>
  );
}
async function Body({ searchParams }: AskedBook) {
  const place = await pickBook((await searchParams).book), { book } = place;
  const frame = (children: React.ReactNode) => <Shell title="Crew housing" sub="Who lives where, and what they pay for it." tab="housing" path="/crew/housing" place={place}>{children}</Shell>;
  if (!book.canChange) return frame(<NoPay />);
  const d = await loadHousing(book);
  return frame(<>
    {d.failed && <PartFailed />}
    {!d.failed && d.places.length === 0 && <EmptyState icon="farm" title="No housing yet" body="Add a bunkhouse, a trailer or a room, then write down who lives there." />}
    <ul className="grid gap-4">{d.places.map((h) => <Home key={h.home.id} h={h} today={d.today} crew={d.crew} link={(id) => inBook(`/crew/people/${id}`, book)} />)}</ul>
    <MoreBox key={d.places.length} title="Add a place"><HousingForm barnId={book.barnId} /></MoreBox>
    <p className="text-[15px] text-muted">Housing for H-2A workers has to pass an inspection before they move in, and it&apos;s free for them. Rent never comes out of anybody&apos;s pay by itself.</p>
  </>);
}
export const HousingPage = (props: AskedBook) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
