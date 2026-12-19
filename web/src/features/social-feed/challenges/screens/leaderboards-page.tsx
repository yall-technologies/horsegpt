import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { myChallenges } from "../challenge-data";

export const leaderboardsMetadata: Metadata = { title: "Leaderboards" };

// C35 standings. Arena, pattern and class boards come from the Results app; challenge boards are here.
export async function LeaderboardsScreen() {
  if (!(await socialSwitch("social_leaderboards"))) notFound();
  const list = await myChallenges();
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Leaderboards" sub="See where you and your friends stand." />
      <section className="grid gap-2"><h2>Results standings</h2>
        <p className="text-muted">Arena, pattern and class standings come from Results. They aren&rsquo;t connected here yet; challenge standings below still count.</p>
        <Link href="/standings" className="inline-flex min-h-12 items-center font-semibold">Open standings</Link>
      </section>
      <section className="grid gap-2"><h2>Challenges</h2>
        {list.rows.length === 0 ? <p className="text-muted">No challenges right now.</p>
          : <ul className="grid gap-1">{list.rows.map((c) => <li key={c.id}><Link href={`/challenges/${c.slug}`} className="inline-flex min-h-12 items-center font-semibold">{c.title}</Link></li>)}</ul>}
      </section>
    </div>
  );
}
