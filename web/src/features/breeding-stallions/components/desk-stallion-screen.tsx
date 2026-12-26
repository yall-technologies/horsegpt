import Link from "next/link";
import { Fact } from "@/components/breeding/bits";
import { todayIn } from "@/lib/care-dates";
import { getStallion, horseLabel, listBreedings, money } from "@/lib/data/breeding";
import { getTz } from "@core/config/tz";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { seasonSum } from "../domain/season-sum";
import { loadMyStallions } from "../services/load-my-stallions";
import { DeskCollections } from "./desk-collections";
import { DeskLinks } from "./desk-links";
import { DeskMares } from "./desk-mares";
import { DeskRights } from "./desk-rights";
import { DeskNotYours } from "./desk-not-yours";
import { DeskRules } from "./desk-rules";
import { DeskSeasons } from "./desk-seasons";
import { DeskStanding } from "./desk-standing";
import { loadSeasons } from "../services/load-seasons";
import { yearOf } from "../domain/year-of";

const TABS = [["bookings", "Bookings"], ["seasons", "Seasons"], ["page", "His page"], ["rights", "Rights"], ["semen", "Semen"]] as const;

/** One stallion's desk, for whoever works for him. */
export async function DeskStallionScreen({ animalId, tab }: { animalId: string; tab?: string }) {
  const tz = await getTz();
  const today = todayIn(tz);
  const year = yearOf(today);
  const s = await getStallion(animalId);
  if (s.state === "error") return <div className="mx-auto mt-4 max-w-[900px]"><ErrorState title="This stallion didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  if (!s.horse) return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="horse" title="Not one of your stallions" body="Only his owner, manager or standing farm sees this page." action={{ label: "Back to breeding", href: "/breeding" }} />;
  const h = s.horse, d = s.details;
  const [bookings, mine, seasons] = await Promise.all([listBreedings({ stallionId: h.id }), loadMyStallions(), loadSeasons(h.id)]);
  const season = bookings.rows.filter((b) => b.season_year >= year);
  const sum = seasonSum(season);
  // This season's fee is what members pay; the standing fee fills in when the season has none.
  const now = seasons.rows.find((x) => x.season_year === year && x.fee_cents != null);
  const fee = now?.fee_cents ?? d?.fee_cents, feeYear = now?.season_year ?? d?.fee_year;
  const current = TABS.find(([k]) => k === tab)?.[0] ?? "bookings";
  const desk = mine.rows.find((x) => x.id === h.id);
  const addHref = `/breeding/new?stallion=${h.id}`;
  // The farm he stands at runs his bookings; his page and fee are his owner's or manager's to change.
  const canEdit = desk?.can_edit ?? false;

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title={horseLabel(h)} sub={[h.breed, h.color, h.foal_year ? `foaled ${h.foal_year}` : null].filter(Boolean).join(" · ") || "Stallion"}
        action={<ButtonLink href={addHref} variant="primary" icon="plus">Add a booking</ButtonLink>} />
      <DeskLinks id={h.id} name={h.name} year={year} />
      <dl className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-4 md:p-5">
        <Fact label="Stud fee">{fee != null ? `${money(fee)}${feeYear ? ` (${feeYear})` : ""}` : "Not set"}</Fact>
        <Fact label="Bookings this season">{sum.booked}</Fact>
        <Fact label="Fees still owed">{money(sum.owedCents)}</Fact>
        <Fact label="Directory">{d?.accepting_bookings ? "Taking bookings" : "Hidden"}</Fact>
      </dl>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <Tabs label="Parts of this page" current={current} items={TABS.map(([key, label]) => ({ key, label, href: `/breeding/stallion/${h.id}?tab=${key}` }))} />
        {current === "bookings" && <DeskMares rows={bookings.rows} failed={bookings.state === "error"} today={today} addHref={addHref} />}
        {current === "seasons" && <><DeskSeasons stallion={h.id} year={year} />{canEdit ? <DeskStanding stallion={h.id} d={d} year={year} /> : <DeskNotYours what="his fee, methods and where he stands" />}</>}
        {current === "page" && (canEdit ? <DeskRules stallion={h.id} d={d} /> : <DeskNotYours what="his page and rules" />)}
        {current === "rights" && <DeskRights stallion={h.id} year={year} breedings={bookings.rows} />}
        {current === "semen" && <DeskCollections stallion={h.id} today={today} breedings={bookings.rows} />}
      </div>
    </div>
  );
}
