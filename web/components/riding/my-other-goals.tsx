import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { listGoals as listRideGoals } from "@features/riding-training/server";

// 1.40 / 1.52 / 2.47: goals set by asking the AI ("all my horses into the app") were saved as riding-and-training goals
// (/ride/goals) and never showed on Goals or Today. This lists the open ones wherever goals are shown.
export async function MyOtherGoals({ compact = false }: { compact?: boolean }) {
  const { rows } = await listRideGoals();
  const open = rows.filter((g) => !g.done_at).slice(0, compact ? 3 : 20);
  if (!open.length) return null;
  if (compact) return (
    <div>
      <p className="font-bold">My goals</p>
      <ul className="mt-1 grid gap-1">
        {open.map((g) => <li key={g.id}><Link href="/ride/goals" className="long-text">{g.title}</Link></li>)}
      </ul>
    </div>
  );
  return (
    <section aria-labelledby="h-other-goals" className="mt-8 grid gap-3">
      <h2 id="h-other-goals">Your other goals</h2>
      <ul className="grid gap-2">
        {open.map((g) => (
          <li key={g.id} className="rounded-[16px] border border-line bg-card p-4">
            <Link href="/ride/goals" className="font-semibold long-text">{g.title}</Link>
            <p className="text-[15px] text-muted">Set {longDate(g.starts_on)}{g.ends_on ? `, finish by ${longDate(g.ends_on)}` : ""}. Mark it done or remove it on Riding goals.</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
