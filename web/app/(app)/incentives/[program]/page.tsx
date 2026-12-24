import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { getProgram } from "@/lib/data/stallions";
import { DISCIPLINE_LABEL, asDiscipline, dayLabel, daysLeftLabel, stallionHref } from "@/lib/incentives";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { cx } from "@core/ui/cx";
import { BackLink, SourceLink } from "@/components/stallions/bits";

const readProgram = cache(getProgram);
export const generateMetadata = pageTitle<{ program: string }>("Incentive program", async ({ program }) => (await readProgram(decodeURIComponent(program))).program?.program);

// One program: fees and deadlines (next one highlighted, past ones marked) and the stallions enrolled for the latest year.
export default async function ProgramPage({ params }: { params: Promise<{ program: string }> }) {
  const { program: raw } = await params;
  const r = await readProgram(decodeURIComponent(raw));
  const back = <BackLink href="/incentives">Incentive programs</BackLink>;
  if (!r.program) {
    return (
      <div className="mx-auto grid max-w-[900px] gap-4">{back}
        {r.state === "error" ? <ErrorState title="This program didn't load" body="Nothing is lost. Try again in a minute." />
          : <EmptyState icon="ribbon" title={r.state === "missing" ? "Incentive programs aren't switched on yet" : "We don't have this program"} body="Pick a program from the list." action={{ label: "All programs", href: "/incentives" }} />}
      </div>
    );
  }
  const p = r.program;
  const next = r.fees.find((f) => f.next) ?? null;
  const check = `/incentives/check?program=${encodeURIComponent(p.program_slug)}`;
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      {back}
      <PageHeader title={p.program}
        sub={<>{[DISCIPLINE_LABEL[asDiscipline(p.discipline)], p.first_year ? `${p.first_year}–${p.last_year ?? ""}` : null].filter(Boolean).join(" · ")}{p.website ? <> · <SourceLink href={p.website} label="Program website" /></> : null}</>}
        action={<ButtonLink href={check} variant="primary" icon="check" className="max-md:hidden">Check a horse</ButtonLink>} />
      <ButtonLink href={check} variant="primary" icon="check" className="-mt-3 w-full md:hidden">Check a horse</ButtonLink>

      {next && next.due && (
        <section aria-labelledby="next-h" className="grid gap-1 rounded-[16px] border border-gold-line bg-gold-soft p-4 md:p-5">
          <h2 id="next-h" className="text-[15px] font-semibold text-gold-ink">Next deadline</h2>
          <p className="text-[20px] font-bold leading-snug">{next.item ?? "Payment"}: {dayLabel(next.due)}</p>
          <p className="text-[16px] num">{daysLeftLabel(next.days ?? 0)}{next.amountText ? ` · Fee ${next.amountText}` : ""}{next.year ? ` · ${next.year}` : ""}</p>
        </section>
      )}

      <section aria-labelledby="fees-h" className="grid gap-3">
        <h2 id="fees-h">Fees and deadlines</h2>
        {r.feesState === "error" ? <ErrorState title="Fees can't be read right now" body="Try again in a minute, or check the program's website." />
          : !r.fees.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No fees on file{r.feesState === "missing" ? " yet: this part isn't switched on" : ""}. Check the program&apos;s website.</p>
          : (
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {r.fees.map((f, i) => (
                <li key={`${f.item}-${f.year}-${i}`} className={cx("grid gap-1 px-4 py-3 md:grid-cols-[1fr_auto] md:items-start md:px-5", f.next && "bg-teal-soft")}>
                  <div className="min-w-0">
                    <p className={cx("font-semibold long-text", f.past && "text-muted")}>{f.item ?? "Fee"}{f.year ? <span className="font-normal text-muted"> · {f.year}</span> : null}</p>
                    <p className={cx("text-[15px]", f.past && "text-muted")}>
                      {f.due ? `Due ${dayLabel(f.due)}` : f.due_date ? `Due: ${f.due_date}` : "No date listed"}
                      {f.detail ? ` · ${f.detail}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                    <span className={cx("text-[18px] font-bold num", f.past && "text-muted")}>{f.amountText ?? "Fee not listed"}</span>
                    {f.next ? <Badge tone="teal">Next · {daysLeftLabel(f.days ?? 0)}</Badge>
                      : f.past ? <Badge>Past</Badge>
                      : f.days != null ? <span className="text-[14.5px] text-muted num">{daysLeftLabel(f.days)}</span> : null}
                  </div>
                  <p className="text-[14.5px] md:col-span-2"><SourceLink href={f.source_url} /></p>
                </li>
              ))}
            </ol>
          )}
        <p className="text-[15px] text-muted">Dates and amounts are copied from the program&apos;s published fee list and can change. Always check the program&apos;s own rules before you pay.</p>
      </section>

      <section aria-labelledby="sta-h" className="grid gap-3">
        <h2 id="sta-h">Stallions enrolled{r.stallionYear ? ` for ${r.stallionYear}` : ""}</h2>
        {r.stallionsState === "error" ? <ErrorState title="Stallions can't be read right now" body="Try again in a minute." />
          : !r.stallions.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No stallions on file for this year{r.stallionsState === "missing" ? " yet: this part isn't switched on" : ""}.</p>
          : (
            <>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {r.stallions.map((s) => (
                  <li key={s.stallion}>
                    <Link href={stallionHref(s.stallion)} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line bg-card px-3.5 py-2 font-semibold text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="min-w-0 flex-1 long-text">{s.stallion}</span><Icon name="chevronRight" size={18} className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-[15px]">
                {r.stallions.length >= 50 ? "Showing the first 50. " : ""}
                <Link href={`/stallions?program=${encodeURIComponent(p.program)}${r.stallionYear ? `&year=${r.stallionYear}` : ""}`}>Search all enrolled stallions</Link>
              </p>
            </>
          )}
      </section>
    </div>
  );
}
