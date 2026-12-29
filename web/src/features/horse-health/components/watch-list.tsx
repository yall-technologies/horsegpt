import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { longDate, todayIn } from "@/lib/care-dates";
import { listReadingsForHorses } from "@/lib/data/health";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { endWatchAction } from "../actions/end-watch";
import { healthLists } from "../data/lists";
import { openWatches } from "../data/watches";
import { watchDay } from "../domain/watch-days";

/** Horses being watched: the day they're on, their last temperature, and a plain warning when one ran high. */
export async function WatchList({ names }: { names: ReadonlyMap<string, string> }) {
  const [watches, tz, lists] = await Promise.all([openWatches(), getTz(), healthLists()]), rows = watches.rows.filter((w) => names.has(w.animalId));
  if (watches.state === "error") return <ErrorState title="Some of this didn't load." body="Check your signal and reload the page before you go by it." />;
  if (!rows.length) return null;
  const readings = await listReadingsForHorses(rows.map((w) => w.animalId)), today = todayIn(tz), high = lists.vitals.temp.high ?? Infinity;
  return (
    <section aria-labelledby="h-watch" className="grid gap-3">
      <h2 id="h-watch">Watching for a fever</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((w) => {
          const loaded = !readings.failed && readings.byHorse.has(w.animalId);
          const at = watchDay(w, readings.byHorse.get(w.animalId) ?? [], today, high), name = names.get(w.animalId);
          return (
            <li key={w.id} className={`grid content-start gap-2 rounded-[16px] border p-4 ${at.fevers.length ? "border-error-line bg-error-soft" : "border-line bg-card"}`}>
              <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 text-[18px] long-text">{name}</h3><Badge tone={at.over ? "ok" : "teal"}>{at.over ? "Days are up" : `Day ${at.day} of ${at.days}`}</Badge></div>
              {w.reason && <p className="text-muted long-text">{w.reason}</p>}
              {at.fevers.length > 0 && <p role="alert" className="font-semibold">{`${at.fevers.length === 1 ? "One temperature" : `${at.fevers.length} temperatures`} over ${high} °F. Keep ${name} apart from other horses and call your vet.`}</p>}
              <p>{at.last ? `${at.checks} temperature${at.checks === 1 ? "" : "s"} so far. Last: ${at.last.temp} °F on ${longDate(at.last.on)}.` : loaded ? "No temperature written down yet." : "The temperatures didn't load, so a fever may not show here. Reload the page."}{!at.over && ` Ends ${longDate(w.endsOn)}.`}</p>
              <div className="flex flex-wrap items-start gap-2">
                {!at.over && <ButtonLink href={`/care/${w.animalId}#vitals`} variant="primary" size="sm" icon="gauge">Log a temperature</ButtonLink>}
                <ActionForm action={endWatchAction} submit={at.over ? "Finish" : "Stop watching"} variant="ghost" hidden={{ id: w.id, horse: w.animalId }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[15px] text-muted"><Link href="/health/diseases">What to watch for, disease by disease</Link></p>
    </section>
  );
}
