import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { dayLabel, programSlug } from "@/lib/incentives";
import { PAID_LABEL } from "../domain/incentive-dates";
import type { HorseIncentives } from "../services/load-incentives";

const link = "inline-flex min-h-12 items-center font-semibold underline";

export function IncentiveComing({ data, animalId, horse, canAdd, enrolled }: { data: HorseIncentives; animalId: string; horse: string; canAdd: boolean; enrolled: boolean }) {
  return (
    <>
      {data.failed && <p role="alert" className="error-box">Some incentive deadlines couldn&apos;t be read. Try again in a minute.</p>}
      {enrolled && (
        <section aria-labelledby="inc-coming" className="grid gap-2">
          <h3 id="inc-coming">Coming deadlines</h3>
          {!data.coming.length ? <p className="text-muted">None listed in the next {data.ahead} days. Check with the program to be sure.</p> : (
            <ul className="divide-y divide-line rounded-[14px] border border-line bg-card px-3.5">
              {data.coming.map((c) => (
                <li key={`${c.program}|${c.label}|${c.due}`} className="grid gap-0.5 py-2.5">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">{dayLabel(c.due)}{c.soon && <Badge tone="warn">Soon</Badge>}</span>
                  <span className="long-text">{c.program}: {c.label}</span>
                  <span className="text-[15px] text-muted">{c.cost ? `Cost ${c.cost}` : "Cost not listed"}. Nomination: {c.paid ? (PAID_LABEL[c.paid] ?? c.paid).toLowerCase() : "check the list above"}.</span>
                  <Link href={`/incentives/${encodeURIComponent(c.slug ?? programSlug(c.program))}`} className={`${link} justify-self-start`}>See {c.program}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {data.mayQualify.length > 0 && (
        <section aria-labelledby="inc-may" className="grid gap-2">
          <h3 id="inc-may">Not nominated yet, but may qualify</h3>
          <p className="text-[15px] text-muted">{horse}&apos;s sire is listed with these. Check each program&apos;s rules.</p>
          <ul className="divide-y divide-line rounded-[14px] border border-line bg-card px-3.5">
            {data.mayQualify.map((m) => (
              <li key={m.program} className="grid gap-0.5 py-2.5">
                <span className="font-semibold long-text">{m.program}</span>
                <span className="text-[15px] text-muted">{m.due ? `Next deadline ${dayLabel(m.due)}${m.cost ? `, fee ${m.cost}` : ""}.` : "No coming deadline listed."}</span>
                <Link href={canAdd ? `/incentives/check?horse=${animalId}&program=${encodeURIComponent(m.slug)}` : `/incentives/${encodeURIComponent(m.slug)}`} className={`${link} justify-self-start`}>
                  {canAdd ? `Nominate for ${m.program}` : `See ${m.program}`}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
