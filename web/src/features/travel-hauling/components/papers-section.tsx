import Link from "next/link";
import { Badge, Icon } from "@core/ui";
import { PaperForm } from "@/components/travel/paper-form";
import { longDate } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { latestPapers, type Paper, type Trip } from "@/lib/data/travel";
import { APHIS_STATE_RULES_URL } from "@/lib/travel/trip";
import { stateName } from "@/lib/travel/states";
import { entryRules } from "../data/entry-rules";
import { generalPaperDays } from "../data/settings";
import { judgePaper, strictest, type EntryRule, type PaperJudge } from "../domain/papers";
import { StateRule } from "./state-rule";

type Need = ReturnType<typeof strictest>;
const JUDGED: Record<Exclude<PaperJudge, "ok">, { tone: "danger" | "warn"; words: (d: string, n: number) => string }> = {
  missing: { tone: "warn", words: () => "Not on file" },
  old: { tone: "danger", words: (d, n) => `Dated ${d}, older than ${n} days` },
  runs_out: { tone: "warn", words: (d, n) => `Dated ${d}, passes ${n} days before you're home` },
};

function PaperLine({ label, paper, need, trip }: { label: string; paper?: Paper; need: Need; trip: Trip }) {
  if (!need) return null;
  const judge = judgePaper(paper?.date, trip.leaveOn, trip.returnOn, need.days);
  const bad = judge === "ok" ? null : JUDGED[judge];
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{label}</span>
      {bad ? <Badge tone={bad.tone}><Icon name="alert" size={14} />{bad.words(paper ? longDate(paper.date) : "", need.days)}</Badge>
        : <Badge tone="ok"><Icon name="check" size={14} />Dated {longDate(paper?.date ?? trip.leaveOn)}</Badge>}
    </li>
  );
}

const needWords = (what: string, need: Need) => (need ? `${what}: within ${need.days} days${need.states.length ? ` (${need.states.map(stateName).join(", ")})` : ""}.` : null);

/** Every horse's Coggins and health certificate against every state on the way, there and back. */
export async function PapersSection({ trip }: { trip: Trip }) {
  const away = trip.toStates.filter((s) => s !== trip.fromState);
  // Coming home crosses the line again, so the home state's rule counts too.
  const states = away.length && trip.fromState ? [...away, trip.fromState] : away;
  const [rules, general, papers, horses] = await Promise.all([entryRules(states), generalPaperDays(), latestPapers(trip.animalIds), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const coggins = strictest(states.length ? states : [trip.fromState ?? trip.toStates[0] ?? ""], rules.rules, "cogginsDays", general.coggins);
  const certificate = strictest(states, rules.rules, "certificateDays", general.certificate);
  const checked = states.map((s) => rules.rules.get(s)).filter((r): r is EntryRule => Boolean(r));
  const unknown = states.filter((s) => !rules.rules.has(s));
  return (
    <section aria-labelledby="papers-h" className="grid gap-3">
      <h2 id="papers-h" className="text-[20px]">Papers needed</h2>
      {(papers.failed || rules.failed) && <p role="alert" className="error-box">Some papers or state rules didn&rsquo;t load. Reload the page before you count on this.</p>}
      <div className="grid gap-1 rounded-[16px] border border-line bg-side p-4">
        <p>{states.length ? "You cross a state line, so each horse needs a Coggins test and most states ask for a health certificate." : "You stay in one state. Shows and barns still ask for a Coggins test."}</p>
        {states.length > 0 && <p className="text-[15px]">{[needWords("Coggins", coggins), needWords("Health certificate", certificate)].filter(Boolean).join(" ")}</p>}
        {unknown.length > 0 && <p className="text-[15px]">We have no checked rule for {unknown.map(stateName).join(", ")}, so this uses the usual ones. Ask that state&rsquo;s animal health office.</p>}
      </div>
      {trip.animalIds.length === 0 ? <p className="text-muted">Pick horses with Edit trip and their papers show here.</p> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {trip.animalIds.map((a) => (
            <li key={a} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
              <h3 className="long-text text-[17px]">{names.get(a) ?? "A horse no longer on your list"}</h3>
              {!papers.failed && (
                <ul className="grid gap-1.5">
                  <PaperLine label="Coggins" paper={papers.byHorse.get(a)?.coggins} need={coggins} trip={trip} />
                  <PaperLine label="Health certificate" paper={papers.byHorse.get(a)?.cvi} need={certificate} trip={trip} />
                </ul>
              )}
              <PaperForm tripId={trip.id} horseId={a} horseName={names.get(a) ?? "this horse"} />
            </li>
          ))}
        </ul>
      )}
      {checked.length > 0 && <ul className="grid gap-2">{checked.map((r) => <li key={r.state}><StateRule rule={r} /></li>)}</ul>}
      <p className="text-[15px] text-muted">States change their rules, sometimes overnight in a disease outbreak. Check before you load: <Link href="/travel/entry-rules" className="font-semibold">all state rules</Link>, or <a href={APHIS_STATE_RULES_URL} target="_blank" rel="noopener noreferrer" className="font-semibold">USDA&rsquo;s page<span className="sr-only"> (opens in a new tab)</span></a>.</p>
    </section>
  );
}
