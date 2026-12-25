import { TextInput, Field } from "@/components/care/fields";
import { buttonClass } from "@core/ui/button";
import { dollars } from "@/lib/expense-csv";
import { formsGap, type Earned, type EarnedSpent } from "@/lib/earned-spent";

const GAP = {
  same: () => "Your forms match what the app has on file.",
  forms_more: (gap: string) => `Your forms show ${gap} more than the app has on file. Add the missing runs or invoices so nothing is left out.`,
  app_more: (gap: string) => `The app has ${gap} more than your forms. Small payers may not send a form, so check with your accountant before you leave any of it out.`,
};

type Props = {
  year: string; totals: EarnedSpent; typedForms: string; forms: number | null | "bad"; incomeFailed: boolean;
  loose: Earned; bothCarCosts: boolean;
};

/** Year-end report: earnings on file, less costs, and how that compares with the 1099 forms that came in the mail. */
export function EarnedSpentSection({ year, totals: t, typedForms, forms, incomeFailed, loose, bothCarCosts }: Props) {
  const gap = typeof forms === "number" && !incomeFailed ? formsGap(forms, t.earned) : null;
  return (
    <section aria-labelledby="es-h"><h2 id="es-h" className="mb-2">Earned against spent</h2>
      {incomeFailed && <p role="alert" className="mb-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-4 py-3">Some of your earnings didn&apos;t load, so this total is not complete. Reload the page to try again.</p>}
      <table className="w-full border-collapse text-[15px]"><tbody>
        {t.lines.map((l) => <tr key={l.name} className="border-b border-line"><th scope="row" className="py-1.5 text-left font-normal">{l.name}</th><td className="num text-right">{dollars(l.cents)}</td></tr>)}
        <tr className="border-b border-line"><th scope="row" className="py-1.5 text-left">Earned</th><td className="num text-right font-semibold">{dollars(t.earned)}</td></tr>
        <tr className="border-b border-line"><th scope="row" className="py-1.5 text-left">Spent</th><td className="num text-right font-semibold">{dollars(t.spent)}</td></tr>
        <tr><th scope="row" className="py-1.5 text-left">{t.net < 0 ? "Costs above earnings" : "Left after costs"}</th><td className="num text-right font-semibold" data-testid="net">{dollars(Math.abs(t.net))}</td></tr>
      </tbody></table>
      <div className="mt-2 grid gap-1 text-[14.5px] text-muted">
        {t.noWinnings && <p>No winnings are on file for {year}, so none are counted.</p>}
        {loose.winningsRuns > 0 && <p>{loose.winningsRuns} {loose.winningsRuns === 1 ? "run is" : "runs are"} not tied to one of your horses. {dollars(loose.winnings ?? 0)} in winnings from {loose.winningsRuns === 1 ? "it" : "them"} is counted here but not in the table by horse.</p>}
        {bothCarCosts && <p>You have both mileage and fuel this year. The IRS mileage rate already covers fuel for those miles, so ask your accountant which one to use.</p>}
        <p>This is a sorting aid, not tax advice.</p>
      </div>
      <form method="get" className="no-print mt-3 flex flex-wrap items-end gap-3" aria-label="Compare with your 1099 forms">
        <input type="hidden" name="year" value={year} />
        <Field label="Total on your 1099 forms ($)" htmlFor="es-forms"><TextInput id="es-forms" name="forms" inputMode="decimal" maxLength={16} defaultValue={typedForms} placeholder="4250" /></Field>
        <button type="submit" className={buttonClass("secondary", "md")}>Compare</button>
      </form>
      {forms === "bad" && <p role="alert" className="mt-2">The total should be dollars, like 4250 or 4250.75.</p>}
      {gap && <p role="status" className="mt-2 font-semibold">{GAP[gap.kind](dollars(gap.cents))}</p>}
    </section>
  );
}
