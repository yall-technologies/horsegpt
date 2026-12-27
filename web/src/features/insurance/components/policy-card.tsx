import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { nameOf, type Choice, type Policy } from "../domain/policy";
import { amount, CallLine, Fact, Own } from "./facts";
import { PolicyBadges } from "./policy-badges";

/** One policy in the list: who it is with, when it ends and the number to call. The rest is on its own page. */
export function PolicyCard({ policy, horse, kinds, today, soonDays }: { policy: Policy; horse: string | null; kinds: Choice[]; today: string; soonDays: number }) {
  const kind = nameOf(kinds, policy.kind), open = policy.claims.filter((c) => c.status === "open").length;
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="long-text min-w-0 text-[19px]"><Link href={`/insurance/${policy.id}`} className="inline-flex min-h-12 items-center">{policy.company ? <Own>{policy.company}</Own> : <span>{kind}</span>}</Link></h2>
        <PolicyBadges policy={policy} kind={policy.company ? kind : null} today={today} soonDays={soonDays} />
      </div>
      <dl className="grid gap-1 sm:grid-cols-2">
        <Fact label="Ends">{policy.ends && longDate(policy.ends)}</Fact>
        <Fact label="Horse">{horse && <Own>{horse}</Own>}</Fact>
        <Fact label="Covers up to">{amount(policy.coversCents)}</Fact>
        <Fact label="Policy number">{policy.number && <Own>{policy.number}</Own>}</Fact>
        <Fact label="Open claims">{open > 0 && <span className="num">{open}</span>}</Fact>
      </dl>
      <CallLine phone={policy.claimPhone} />
    </li>
  );
}
