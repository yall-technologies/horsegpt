import Link from "next/link";
import { type EventPage, type MyHorse } from "@/lib/data/events";
import { COGGINS_WHY, type CogginsAnswer } from "@features/uploads-documents";
import { checkPapers, dateRange, PAPER_LABEL } from "@/lib/events-core";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";

import { Section } from "./section";
import { horseLabel } from "./enter";

export function PapersSection({ page, horses, papers, failed, entered }: {
  page: EventPage; horses: MyHorse[]; papers: { animalId: string; kind: string; occurredOn: string; expiresOn: string | null; answer?: CogginsAnswer }[]; failed: boolean; entered: string[];
}) {
  const e = page.event;
  const fmt = (d: string) => dateRange(d, null);
  return (
    <Section id="papers" title="Health papers check" sub={`Coggins and health certificate (CVI) on file, checked against ${dateRange(e.starts_on, e.ends_on)}. Coggins counts for 12 months, a CVI for 30 days, unless the paper says otherwise. The show's own rules win.`}>
      {failed && <ErrorState title="Health records can't be read right now" body="Try again in a minute." />}
      {horses.length === 0 ? <EmptyState icon="horse" title="No horses yet" body="Add your horse, then its Coggins and health certificate, and I'll check them against each show." action={{ label: "Go to my horses", href: "/care" }} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {horses.map((h) => {
            const checks = checkPapers(papers.filter((p) => p.animalId === h.id), e.starts_on, e.ends_on);
            return (
              <li key={h.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4" aria-label={`Papers for ${horseLabel(h)}`}>
                <p className="font-semibold">{horseLabel(h)}{entered.includes(h.id) ? <span className="font-normal text-muted"> · entered</span> : null}</p>
                <ul className="grid gap-1.5">
                  {checks.map((c) => (
                    <li key={c.kind} className="flex items-start gap-2">
                      <Icon name={c.state === "valid" ? "check" : "alert"} className={`mt-0.5 shrink-0 ${c.state === "valid" ? "text-ok" : c.state === "missing" || c.state === "positive" ? "text-error" : "text-gold-ink"}`} />
                      <span><strong>{PAPER_LABEL[c.kind]}:</strong>{" "}
                        {c.state === "valid" ? `Good. Tested ${fmt(c.testedOn!)}, good through ${fmt(c.goodThrough!)}.`
                          : c.state === "expires_before" ? `Expires before the show ends (good through ${fmt(c.goodThrough!)}). Book the vet.`
                          : c.state === "positive" ? `Not good. ${COGGINS_WHY.positive}`
                          : c.state === "no_result" ? `Not ready. ${COGGINS_WHY.none}`
                          : "Missing. None on file."}</span>
                    </li>
                  ))}
                </ul>
                {checks.some((c) => c.state === "no_result") && <Link href={`/health/coggins?horse=${h.id}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Add the Coggins result for {h.barn_name || h.name}</Link>}
                {checks.some((c) => c.state === "missing" || c.state === "expires_before") && <Link href={`/care/${h.id}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Add a paper for {h.barn_name || h.name}</Link>}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
