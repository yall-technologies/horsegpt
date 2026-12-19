import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader, cx } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { socialLimits } from "../../config/limits";
import { memberNames } from "../../people/member-names";
import { board, myChallenges, recount, SCOPES, type Scope } from "../challenge-data";
import { LogForm, Tap } from "../challenge-forms";

export const challengesSlugMetadata: Metadata = { title: "Challenge" };

// One challenge: my progress, join or leave, log days, and the standings with filters.
export async function ChallengesSlugScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ scope?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const list = await myChallenges();
  const c = list.rows.find((x) => x.slug === slug);
  if (!c) notFound();
  if (c.joined && !c.completed_at && c.progress >= c.goal) await recount(c.id);
  const scope = (SCOPES.find(([k]) => k === sp.scope)?.[0] ?? "all") as Scope;
  const [boardsOn, lim] = await Promise.all([socialSwitch("social_leaderboards"), socialLimits()]);
  const rows = boardsOn ? await board(c.id, scope, null, lim.social_feed_page_size) : null;
  const names = await memberNames(rows?.rows.map((r) => r.member) ?? []);
  const open = c.ends_on >= new Date().toISOString().slice(0, c.ends_on.length);
  const h = { challenge: c.id };
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/challenges" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Challenges</Link>
      <PageHeader title={c.title} sub={`${c.starts_on} to ${c.ends_on}${c.sponsor_name ? ` · With ${c.sponsor_name}` : ""}`} />
      {c.about && <p className="long-text">{c.about}</p>}
      {c.joined ? (
        <section className="grid gap-2 rounded-[16px] border border-line p-4">
          <p className="text-[18px] font-semibold">{Math.min(c.progress, c.goal)} of {c.goal}{c.completed_at ? " · Done. Badge earned." : ""}</p>
          <progress max={c.goal} value={Math.min(c.progress, c.goal)} className="w-full accent-teal" aria-label="Progress" />
          {c.kind === "days" && open && <LogForm challenge={c.id} />}
          {!c.completed_at && <Tap what="leave" hidden={h} label="Leave the challenge" />}
        </section>
      ) : open ? <Tap what="join" hidden={h} label="Join" primary /> : <p className="text-muted">This challenge has ended.</p>}
      {rows && (
        <section className="grid gap-2" aria-labelledby="board-h"><h2 id="board-h">Standings</h2>
          <nav aria-label="Who to compare with" className="flex flex-wrap gap-2">{SCOPES.map(([k, l]) => (
            <Link key={k} href={`/challenges/${c.slug}?scope=${k}`} aria-current={k === scope ? "page" : undefined}
              className={cx("inline-flex min-h-12 items-center rounded-full border px-4 font-semibold no-underline", k === scope ? "border-ink bg-soft text-ink" : "border-line text-ink")}>{l}</Link>
          ))}</nav>
          {rows.state === "error" ? <p className="text-muted">Standings didn&rsquo;t load. Your progress still counts.</p>
            : rows.rows.length === 0 ? <p className="text-muted">Nobody here yet.</p>
            : <ol className="grid gap-1">{rows.rows.map((r, i) => <li key={r.member} className="flex gap-3"><span className="num w-8 text-muted">{i + 1}</span><span className="grow">{names.get(r.member)?.name ?? "Member"}</span><span className="num">{r.progress}{r.completed ? " · Done" : ""}</span></li>)}</ol>}
        </section>
      )}
    </div>
  );
}
