import { ErrorState } from "@core/ui";
import { DAY_CHOICES, deskHref, hoursWords, ratingWords, type DeskChoice } from "../domain/desk-view";
import { deskNumbers } from "../server/support-desk";
import { FilterLinks, NotOnYet, StatTile } from "./bits";

export async function DeskNumbersStrip({ choice }: { choice: DeskChoice }) {
  const res = await deskNumbers(choice.days);
  const n = res.rows[0];
  if (res.state === "missing") return <NotOnYet what="The support desk numbers" />;
  if (!n) return <ErrorState title="The numbers didn't load" body="Reload the page to try again." />;
  const rated = ratingWords(n.good, n.okay, n.bad);
  return (
    <section aria-label="How support is doing" className="mb-6 grid gap-3">
      <FilterLinks label="Days counted" current={String(choice.days)}
        items={DAY_CHOICES.map((d) => ({ key: String(d), label: `${d} days`, href: deskHref(choice, { days: d }) }))} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Needs a reply now" n={n.open} state="ok" sub={`${n.waiting} waiting on member`} />
        <StatTile label="Late now" n={n.late} state="ok" />
        <StatTile label="Average first answer" n={hoursWords(n.first_reply_hours)} state="ok" sub={`Tickets from the last ${choice.days} days`} />
        <StatTile label="Closed" n={n.closed} state="ok" sub={`In the last ${choice.days} days, ${n.new} new`} />
        <StatTile label="Ratings" n={rated.main} state="ok" sub={rated.sub ?? undefined} />
      </div>
    </section>
  );
}
