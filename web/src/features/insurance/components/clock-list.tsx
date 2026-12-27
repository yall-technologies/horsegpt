import Link from "next/link";
import { ActButton } from "@features/money";
import { longDate, timeIn, ymdIn } from "@/lib/care-dates";
import { agentTellAction } from "../actions/agent-tell-action";
import { clockCloseAction } from "../actions/clock-close-action";
import { clockLeft, type Clock } from "../domain/clock";
import { nameOf, type Choice, type Policy } from "../domain/policy";
import { CallLine, Own } from "./facts";
import { ToldForm } from "./told-form";

const LEFT = { minutes: "minutes left to tell them", hours: "hours left to tell them", days: "days left to tell them" } as const;
const LATE = { minutes: "minutes past the time to tell them", hours: "hours past the time to tell them", days: "days past the time to tell them" } as const;

function ClockCard({ clock, now, tz, policy, horse, kinds }: { clock: Clock; now: number; tz: string; policy: Policy | undefined; horse: string | null; kinds: Choice[] }) {
  const left = clockLeft(clock.dueAt, now);
  return (
    <li className={`grid gap-3 rounded-[16px] border-[1.5px] p-4 ${left.late ? "border-error-line bg-error-soft" : "border-gold-line bg-gold-soft"}`}>
      <div>
        <h3 className="long-text text-[18px]"><span className="num">{left.count}</span> <span>{left.late ? LATE[left.unit] : LEFT[left.unit]}</span></h3>
        <p className="long-text font-semibold" data-no-translate>{[clock.what, horse].filter(Boolean).join(" · ")}</p>
        {policy && <p className="long-text"><Link href={`/insurance/${policy.id}`} className="inline-flex min-h-12 items-center font-semibold">{policy.company ? <Own>{policy.company}</Own> : <span>{nameOf(kinds, policy.kind)}</span>}</Link></p>}
        <p><span>Tell the insurer by</span> <span className="num">{longDate(ymdIn(clock.dueAt, tz))} {timeIn(clock.dueAt, tz)}</span></p>
        {left.late && <p>Call them now anyway, and say when you first knew.</p>}
      </div>
      <CallLine phone={policy?.claimPhone ?? null} />
      <div className="flex flex-wrap items-start gap-2">
        <ToldForm clockId={clock.id} about={clock.what} />
        {policy?.agentPageId && (clock.agentTold ? <p className="self-center font-semibold">Your agent has been told.</p> : <ActButton action={agentTellAction} fields={{ id: clock.id }} label="Tell my agent" sure="Tap again to send it" about={clock.what} />)}
        <ActButton action={clockCloseAction} fields={{ id: clock.id }} label="Not a claim" sure="Tap again to stop the clock" about={clock.what} variant="ghost" />
      </div>
    </li>
  );
}

/** Clocks still running, the most pressing first. */
export function ClockList({ clocks, failed, now, tz, policies, names, kinds }: {
  clocks: Clock[]; failed: boolean; now: number; tz: string; policies: Policy[]; names: ReadonlyMap<string, string>; kinds: Choice[];
}) {
  if (failed) return <p role="alert" className="font-semibold">Your claim clocks didn&apos;t load. Reload the page to check them.</p>;
  if (!clocks.length) return null;
  return (
    <section aria-label="Tell your insurer" className="grid gap-3">
      <h2>Tell your insurer</h2>
      <ul className="grid gap-3">
        {clocks.map((c) => {
          const policy = policies.find((p) => p.id === c.policyId);
          return <ClockCard key={c.id} clock={c} now={now} tz={tz} policy={policy} horse={policy?.horseId ? names.get(policy.horseId) ?? null : null} kinds={kinds} />;
        })}
      </ul>
    </section>
  );
}
