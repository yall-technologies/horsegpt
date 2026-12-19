import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { socialSwitch } from "../../config/switches";
import { memberNames } from "../../people/member-names";
import { myChallenges, myStreaks, streaksOn } from "../challenge-data";
import { NewChallengeForm, Tap } from "../challenge-forms";

export const challengesMetadata: Metadata = { title: "Challenges" };
const COUNTS = { posts: "posts", checkins: "check-ins", days: "days" } as const;

// C35: challenges with my progress, my streaks, and the way to standings.
export async function ChallengesScreen() {
  const [on, streaksAllowed, me] = await Promise.all([socialSwitch("social_challenges"), socialSwitch("social_streaks"), getMe()]);
  if (!on) notFound();
  const [list, streaks, mine] = await Promise.all([myChallenges(), streaksAllowed ? myStreaks() : null, me && streaksAllowed ? streaksOn(me.userId) : true]);
  const names = await memberNames(streaks?.rows.map((s) => s.friend) ?? []);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Challenges" sub="Ride, post and show your way to badges." />
      <p className="flex flex-wrap gap-3"><Link href="/leaderboards" className="font-semibold">Leaderboards</Link><Link href="/recap" className="font-semibold">My season</Link></p>
      {list.rows.length === 0 ? <p className="text-muted">No challenges right now. Check back soon.</p> : (
        <ul className="grid gap-2">{list.rows.map((c) => (
          <li key={c.id}><Link href={`/challenges/${c.slug}`} className="grid min-h-12 gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline">
            <span className="font-semibold">{c.title}{c.completed_at ? " · Done" : ""}</span>
            <span className="text-[14.5px] text-muted">{c.joined ? `${Math.min(c.progress, c.goal)} of ${c.goal} ${COUNTS[c.kind]}` : `${c.goal} ${COUNTS[c.kind]} · ${c.entrants} joined`}{c.sponsor_name ? ` · With ${c.sponsor_name}` : ""}</span>
          </Link></li>
        ))}</ul>
      )}
      {streaksAllowed && (
        <section className="grid gap-2"><h2>Streaks</h2>
          {!mine ? <p className="text-muted">Streaks are off for you.</p>
            : streaks?.rows.length ? <ul className="grid gap-1">{streaks.rows.map((s) => <li key={s.friend}><strong className="num">{s.days}</strong> days with {names.get(s.friend)?.name ?? "a member"}{s.at_risk ? " · answer today to keep it" : ""}</li>)}</ul>
            : <p className="text-muted">React to or comment on a friend&rsquo;s post on days they do the same for you.</p>}
          {me && <Tap what="streaks" hidden={{ on: mine ? "0" : "1" }} label={mine ? "Turn streaks off" : "Turn streaks on"} />}
        </section>
      )}
      {me?.isAdmin && <section className="grid gap-2"><h2>New challenge</h2><NewChallengeForm /></section>}
    </div>
  );
}
