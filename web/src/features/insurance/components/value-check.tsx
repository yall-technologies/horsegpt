import { longDate } from "@/lib/care-dates";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { salesLike } from "../data/value";
import { judgeValue, type ValueWord } from "../domain/value";
import { amount, Fact, Own } from "./facts";

const SAYS: Record<ValueWord, string> = {
  few: "Not enough sales of horses like this one yet to compare.",
  over: "Insured for more than most horses like this one sold for. Ask your agent if the premium still fits.",
  under: "Insured for less than most horses like this one sold for. Ask your agent if the cover still fits.",
  near: "Close to what horses like this one sold for.",
};
const KINDS = new Set(["mortality", "theft", "loss_of_use"]);
/** The kinds of policy that insure what the horse itself is worth. */
export const valueKind = (kind: string) => KINDS.has(kind);

/** The insured value beside real sale prices of the same breed and sex. Says so when there are too few sales. */
export async function ValueCheck({ horseId, insuredCents }: { horseId: string; insuredCents: number }) {
  if (!(await readLiveFlag("insurance_value_check"))) return null;
  const n = await liveNumbers(["insurance_value_min_sales", "insurance_value_years", "insurance_value_gap_percent"] as const);
  const s = await salesLike(horseId, n.insurance_value_years);
  const word = s && judgeValue(insuredCents, s, n.insurance_value_min_sales, n.insurance_value_gap_percent);
  return (
    <section aria-label="Value check" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 className="text-[19px]">Value check</h2>
      {!s || !word ? <p role="alert">The sale prices didn&apos;t load. Reload the page to try again.</p> : (
        <>
          <p className="font-semibold">{SAYS[word]}</p>
          <dl className="grid gap-1 sm:grid-cols-2">
            <Fact label="Insured for">{amount(insuredCents)}</Fact>
            {word !== "few" && <><Fact label="Middle price">{amount(s.middleCents)}</Fact><Fact label="Most sold from">{amount(s.lowCents)}</Fact><Fact label="Most sold up to">{amount(s.highCents)}</Fact></>}
            <Fact label="Sales found"><span className="num">{s.sales}</span></Fact>
            <Fact label="This horse last sold for">{amount(s.ownCents)}</Fact>
            <Fact label="Sold on">{s.ownOn && longDate(s.ownOn)}</Fact>
            <Fact label="Sold at">{s.ownSale && <Own>{s.ownSale}</Own>}</Fact>
          </dl>
          <p className="text-[14.5px] text-muted"><span>Same breed and sex, from sale results on HorseGPT. Years looked back:</span> <span className="num">{n.insurance_value_years}</span>. <span>This is not an appraisal.</span></p>
        </>
      )}
    </section>
  );
}
