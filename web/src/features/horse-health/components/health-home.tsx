import { callName, listHorses } from "@/lib/data/care";
import { PageHeader } from "@core/ui/page-header";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { ButtonLink } from "@core/ui/button";
import { DueSoon } from "@features/today-reminders";
import { dueList } from "@features/today-reminders/server";
import { myAsks } from "../data/asks";
import { waitingNotes } from "../data/links";
import { healthNumbers } from "../data/numbers";
import { healthSwitches } from "../data/switches";
import { dueForHealth, nextByHorse } from "../domain/health-due";
import { needsYou } from "../domain/needs-you";
import { alertsClose } from "../services/alerts-close";
import { planViews } from "../services/plan-views";
import { HomeLinks } from "./home-links";
import { HorseCards } from "./horse-cards";
import { NeedsList } from "./needs-list";
import { WatchList } from "./watch-list";
import { WatchSheet } from "./watch-sheet";

const NOTES = 20;

/** Horse Health's home: what needs you, what's due, each horse, and every tool. */
export async function HealthHome() {
  const [horses, due, medicine, asks, notes, alerts, numbers, on] = await Promise.all([listHorses(), dueList(), planViews(null), myAsks(), waitingNotes(NOTES), alertsClose(), healthNumbers(), healthSwitches()]);
  const mine = horses.rows.map((h) => ({ id: h.id, name: callName(h) })), names = new Map(mine.map((h) => [h.id, h.name]));
  const items = dueForHealth(due.items, due.today, numbers), failed = horses.failed || due.failed || medicine.failed || medicine.state === "error" || asks.failed || notes.state === "error" || alerts.failed;
  return (
    <>
      <PageHeader title="Health tools" sub="What needs you, what's due, and every record. These tools help you notice problems early. They never replace your vet."
        action={mine.length ? <div className="flex flex-wrap gap-2"><ButtonLink href="/care" variant="primary" icon="plus">Add a record</ButtonLink><WatchSheet /></div> : undefined} />
      <div className="grid gap-9">
        {failed && <ErrorState title="Some of this didn't load." body="Check your signal and reload the page before you go by it." />}
        {!horses.failed && !mine.length && <EmptyState icon="horse" title="Add a horse first" body="Shots, medicine, papers and reminders all belong to a horse." action={{ label: "Add a horse", href: "/horses/new" }} />}
        <NeedsList needs={needsYou({ plans: medicine.plans, asks: asks.rows, notes: notes.rows, alerts: alerts.rows, names })} />
        <WatchList names={names} />
        {mine.length > 0 && (
          <>
            <section aria-labelledby="h-due" className="grid max-w-4xl gap-3">
              <h2 id="h-due">Due soon</h2>
              {items.length ? <DueSoon items={items} horses={mine} today={due.today} /> : !due.failed && <p className="text-muted">Nothing on file is due. Log a shot, a trim or a test and the next one shows up here by itself.</p>}
            </section>
            <HorseCards horses={horses.rows} next={nextByHorse(due.items)} today={due.today} />
          </>
        )}
        <HomeLinks hide={on.asks || asks.rows.length ? [] : ["/health/asks"]} />
      </div>
    </>
  );
}
