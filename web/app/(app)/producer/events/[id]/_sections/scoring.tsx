import { classPurse, classResults, eventClasses, eventEntries } from "@/lib/data/producer";
import { CLASS_STATUS, defaultDivisionSplit, defaultPlacePcts, money, splitCents } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { ResultsTable } from "./results-table";
import { finalizeAction } from "../../../office-actions-run";
import { ClassNotes, ClassScreens, FixResults, takesRuns, withoutRuns } from "@features/producer-office/server";

import { need } from "@core/data/need";
export async function ScoringSection({ eventId }: { eventId: string; pick?: string }) {
  const [classes, entries] = await Promise.all([eventClasses(eventId), eventEntries(eventId)]);
  if (classes.state === "error") return <ErrorState title="Classes can't be read right now" body="Try again in a minute." />;
  if (!classes.rows.length) return <EmptyState icon="flag" title="No classes yet" body="Add classes, take entries and draw first." action={{ label: "Add classes", href: `/producer/events/${eventId}?tab=classes` }} />;
  const data = await Promise.all(classes.rows.map(async (c) => ({ results: await classResults(c.id), purse: await classPurse(c.id) })));
  const saves = new Map(classes.rows.map((c, i) => [c.id, data[i]?.results.rows.length ?? 0]));
  return (
    <div className="grid gap-6">
      {classes.rows.map((c, i) => {
        const { results, purse } = need(data[i], "class results");
        const saved = results.rows.length;
        const divPcts = defaultDivisionSplit(c.division_count);
        const placePcts = defaultPlacePcts(c.places_paid ?? 4);
        const byRule = c.payout_by === "rule";
        const shares = purse && !byRule ? splitCents(purse.purse_cents, divPcts) : [];
        const source = takesRuns(c.rides_as) ? classes.rows.find((x) => x.id === c.rides_on) : undefined;
        const canFinalize = saved > 0 || (source ? (saves.get(source.id) ?? 0) > 0 : false);
        return (
          <section key={c.id} aria-labelledby={`sc-${c.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-start gap-2">
              <h2 id={`sc-${c.id}`} className="min-w-0 flex-1 text-[19px]">{c.name} <span className="text-[15px] font-normal text-muted">({saved} runs saved)</span></h2>
              <Badge tone={c.status === "final" ? "ok" : "neutral"}>{CLASS_STATUS[c.status] ?? c.status}</Badge>
            </div>
            {source ? <p className="text-[15.5px]"><span>Takes its runs from </span><strong>{source.name}</strong>.</p> : ["drawn", "running", "results_in", "final"].includes(c.status)
              ? <ButtonLink href={`/producer/events/${eventId}/score/${c.id}`} variant="primary" className="justify-self-start">Open scorer<span className="sr-only">: {c.name}</span></ButtonLink>
              : <p className="text-[15.5px] text-muted">Draw this class first, then score it here.</p>}
            <ClassNotes stale={c.needs_rework} noRuns={saved > 0 && (c.rides_as === "sidepot" || c.rides_as === "carryover") ? withoutRuns(c.id, entries.rows, results.rows) : []} />
            <ClassScreens eventId={eventId} classId={c.id} name={c.name} />
            {purse && (
              <p className="text-[15.5px]">Purse <strong className="num">{money(purse.purse_cents)}</strong> from {purse.entries} entries ({money(purse.gross_cents)} in fees, {money(purse.office_cents)} office, {money(purse.added_cents)} added).
                {c.division_count > 1 && !byRule && <> By division: {shares.map((s, j) => `${j + 1}D ${money(s)}`).join(", ")}.</>}</p>
            )}
            {canFinalize && (
              <div className="grid gap-1 rounded-[12px] border border-line px-3 py-3">
                <h3 className="text-[17px]">{c.status === "final" ? "Work out placings again (after a correction)" : "Finalize: placings and payouts"}</h3>
                <OfficeForm action={finalizeAction} hidden={{ event: eventId, class: c.id }} submit={<>{byRule ? "Work out placings and money" : "Finalize"}<span className="sr-only"> {c.name}</span></>} reset={false} className="mt-2" label={`Finalize ${c.name}`}>
                  <div className="grid gap-3 md:grid-cols-3">
                    {!byRule && <>
                      <Field label={`Purse split by division (%)${c.division_count > 1 ? `, 1D to ${c.division_count}D` : ""}`} htmlFor={`dp-${c.id}`}><TextInput id={`dp-${c.id}`} name="div_pcts" defaultValue={divPcts.join(", ")} /></Field>
                      <Field label="Split by place (%)" htmlFor={`pp-${c.id}`}><TextInput id={`pp-${c.id}`} name="place_pcts" defaultValue={placePcts.join(", ")} /></Field>
                    </>}
                    <Field label="Post as" htmlFor={`of-${c.id}`}><Select id={`of-${c.id}`} name="official" defaultValue="yes"><option value="yes">Official results</option><option value="no">Unofficial for now</option></Select></Field>
                  </div>
                </OfficeForm>
              </div>
            )}
            {results.state === "ok" && results.rows.some((r) => r.place != null) && <ResultsTable eventId={eventId} classId={c.id} rows={results.rows} caption={c.name} />}
            {saved > 0 && <FixResults eventId={eventId} rows={results.rows} name={c.name} />}
          </section>
        );
      })}
    </div>
  );
}
