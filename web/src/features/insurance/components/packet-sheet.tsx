import type { ReactNode } from "react";
import { longDate } from "@/lib/care-dates";
import { costTotal, PICK_KINDS, PICK_TITLES, type PickKind } from "../domain/packet";
import { amount, Fact, Own } from "./facts";

type Item = { kind: PickKind; day: string | null; title: string; words: string | null; amountCents: number | null; href?: string | null };
export type PacketFacts = { company: string | null; number: string | null; kind: string; horse: string | null; day: string; what: string; claimNo: string | null; askedCents: number | null; from?: string; note: string | null };

/** A claim packet as the insurer reads it, on screen, on paper and behind the private link. */
export function PacketSheet({ facts: f, items, empty }: { facts: PacketFacts; items: Item[]; empty?: ReactNode }) {
  const total = costTotal(items);
  return (
    <div className="grid gap-5">
      <dl className="grid gap-1 sm:grid-cols-2">
        <Fact label="From">{f.from && <Own>{f.from}</Own>}</Fact>
        <Fact label="Insurance company">{f.company && <Own>{f.company}</Own>}</Fact>
        <Fact label="Kind">{f.kind}</Fact>
        <Fact label="Policy number">{f.number && <Own>{f.number}</Own>}</Fact>
        <Fact label="Claim number">{f.claimNo && <Own>{f.claimNo}</Own>}</Fact>
        <Fact label="Horse">{f.horse && <Own>{f.horse}</Own>}</Fact>
        <Fact label="Day it happened">{longDate(f.day)}</Fact>
        <Fact label="Amount claimed">{amount(f.askedCents)}</Fact>
      </dl>
      <div><p className="text-muted">What happened</p><p className="long-text whitespace-pre-line font-semibold" data-no-translate>{f.what}</p></div>
      {f.note && <div><p className="text-muted">Note</p><p className="long-text whitespace-pre-line" data-no-translate>{f.note}</p></div>}
      {items.length === 0 && empty}
      {PICK_KINDS.map((kind) => {
        const list = items.filter((i) => i.kind === kind);
        return list.length > 0 && (
          <section key={kind} aria-label={PICK_TITLES[kind]} className="grid gap-1">
            <h3 className="text-[18px]">{PICK_TITLES[kind]}</h3>
            <ul>
              {list.map((i, n) => (
                <li key={n} className="border-t border-line py-2">
                  <p className="flex flex-wrap justify-between gap-x-4 font-semibold">{i.href ? <a href={i.href} target="_blank" rel="noreferrer" className="long-text inline-flex min-h-12 min-w-0 items-center" data-no-translate>{i.title}</a> : <span className="long-text min-w-0" data-no-translate>{i.title}</span>}{amount(i.amountCents)}</p>
                  {i.day && <p className="num text-muted">{longDate(i.day)}</p>}
                  {i.words && <p className="long-text whitespace-pre-line" data-no-translate>{i.words}</p>}
                </li>
              ))}
            </ul>
            {kind === "cost" && <p className="flex justify-between gap-3 border-t border-line pt-2 font-semibold"><span>Total</span>{amount(total)}</p>}
          </section>
        );
      })}
    </div>
  );
}
