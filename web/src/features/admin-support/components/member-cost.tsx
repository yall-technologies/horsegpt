import Link from "next/link";
import { getMemberCost } from "../services/get-member-cost";
import { missingBills, planMargins, totalMargin } from "../domain/member-cost";
import { DataTable, Section, StatTile, num, td, usd } from "./bits";

const MONEY = [["money", "Plan money"], ["fees", "Card fees"], ["ai", "AI"], ["share", "Part of the bills"], ["left", "Left"], ["leftEach", "Left per member"]] as const;
const HEAD = ["Plan", "Members", "Paying", ...MONEY.map(([, words]) => words)];

/** What a member costs and brings in each month, by plan. */
export async function MemberCost() {
  const r = await getMemberCost();
  if (!r) return <Section id="member-cost" title="Cost per member"><p role="alert" className="error-box">These numbers didn&rsquo;t load. Reload the page to try again.</p></Section>;
  const rows = planMargins(r);
  const all = totalMargin(rows);
  const missing = missingBills(r);
  return (
    <Section id="member-cost" title="Cost per member" sub="One month: what plans bring in, less card fees, the last 30 days of AI, and the bills split evenly over all members.">
      {missing.length > 0 && (
        <p role="note" className="rounded-[12px] border border-line bg-side p-4 text-[15px]">
          <strong>Not the full cost yet.</strong> Still missing: {missing.join(", ")}. <Link href="/admin/settings" className="font-semibold text-teal underline">Add the bills in Settings</Link>{r.card_fee_share === null && "; card fees fill in after the first plan payment"}.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Cost per member" n={usd(all.costEach)} state="ok" sub={`${num(all.members)} members, free ones included.`} />
        <StatTile label="Left per member" n={usd(all.leftEach)} state="ok" sub="Plan money less every cost counted so far." />
        <StatTile label="AI calls with no price" n={r.unpriced_calls} state="ok" sub="These count as $0, so the real AI cost is higher." />
      </div>
      <DataTable caption="Cost and money by plan, one month" head={HEAD}>
        {[...rows, all].map((p) => (
          <tr key={p.slug} className={p.slug === all.slug ? "font-semibold" : undefined}>
            <td className={td}>{p.name}</td><td className={td}>{num(p.members)}</td><td className={td}>{num(p.paying)}</td>
            {MONEY.map(([k]) => <td key={k} className={`${td} tabular-nums`}>{usd(p[k])}</td>)}
          </tr>
        ))}
      </DataTable>
    </Section>
  );
}
