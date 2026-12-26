import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { count, day, historyHref } from "@/components/results/format";
import { ResultsTabs } from "@/components/results/results-tabs";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { leaveChallenge } from "../actions/leave-challenge";
import { challengeBoard, myChallenges, type Standing } from "../data/challenges";
import { PHASE_LABEL, joinedLate, phaseOf } from "../domain/challenge";
import { placesOf } from "../domain/leaders";
import { ChallengePoints } from "./challenge-points";
import { ShareWithCode } from "@/components/social/share-with-code";

const Frame = ({ children }: { children: React.ReactNode }) => <div className="mx-auto grid max-w-[1000px] gap-5"><p><Link href="/results/challenges" className="inline-flex min-h-12 items-center font-semibold">All challenges</Link></p>{children}</div>;

function Row({ s, place, mine, late }: { s: Standing; place: number; mine: boolean; late: boolean }) {
  const parts: [string, number][] = s.score ? [["Runs", s.score.runs], ["Checks", s.score.checks], ["Wins", s.score.wins]] : [];
  return (
    <li className="flex items-center gap-3 px-4 py-2 md:px-5">
      <span className="w-10 shrink-0 text-[20px] font-bold num">{s.score ? place : ""}</span>
      <span className="min-w-0 flex-1">
        <Link href={historyHref(s.kind, s.src, s.ref, s.name)} className="inline-flex min-h-12 items-center font-semibold underline long-text">{s.name}</Link>{mine && <> <Badge tone="teal">You</Badge></>}
        <span className="flex flex-wrap gap-x-3 text-[14.5px] text-muted">{s.score ? parts.map(([w, n]) => <span key={w}><span>{w}</span> <span className="num">{count(n)}</span></span>) : "These results didn't load"}</span>
        {late && <span className="block text-[14.5px] text-muted"><span>Joined late:</span> <span className="num">{day(s.joined_at)}</span></span>}
      </span>
      {s.score && <span><strong className="text-[20px] num">{count(s.score.points)}</strong> <span className="text-muted">points</span></span>}
    </li>
  );
}

export async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [on, all, me, today] = await Promise.all([readLiveFlag("results_challenges"), myChallenges(), db(), getTz().then(todayIn)]);
  const c = on ? all?.find((x) => x.id === id) : undefined;
  if (on && !all) return <Frame><ErrorState title="This challenge didn't load" body="Try again in a minute." /></Frame>;
  if (!c) return <Frame><EmptyState icon="trophy" title="No challenge here" body="It was ended, or you aren't in it. Open the link you were sent to join." action={{ label: "My challenges", href: "/results/challenges" }} /></Frame>;
  const board = await challengeBoard(c);
  const places = placesOf((board ?? []).map((s) => s.score?.points ?? -1));
  const [owner, phase, link] = [c.owner_id === me.userId, phaseOf(c, today), `/results/challenges?join=${c.code}`];
  const inIt = board?.some((s) => s.user_id === me.userId);
  return (
    <Frame>
      <PageHeader title={c.name} sub={`${day(c.starts_on)} to ${day(c.ends_on)}`} />
      <ResultsTabs current="challenges" />
      <div className="flex flex-wrap items-center gap-3"><Badge tone={phase === "on" ? "teal" : "neutral"}>{PHASE_LABEL[phase]}</Badge><ChallengePoints p={c} /></div>
      {phase !== "over" && <>{inIt && phase === "on" ? <p className="text-[15px] text-muted">Picks are held once a challenge has started.</p> : <p><Link href={link} className="inline-flex min-h-12 items-center font-semibold underline">{inIt ? "Change who scores for me" : "Pick who scores for me"}</Link></p>}<ShareWithCode path={link} what={c.name} note="Anyone with a HorseGPT account who gets this link can join." /></>}
      {!board ? <ErrorState title="The scores didn't load" body="Try again in a minute." /> : !board.length ? <EmptyState icon="trophy" title="Nobody has joined yet" body="Pick who scores for you, then send the link." />
        : <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="challenge-board">{board.map((s, i) => <Row key={s.id} s={s} place={places[i] ?? 0} mine={s.user_id === me.userId} late={joinedLate(c, s.joined_at)} />)}</ol>}
      <p className="text-[15px] text-muted">Points come from published results only, so a run counts once its show&apos;s results are in.</p>
      <ActionForm action={leaveChallenge} hidden={{ id: c.id }} submit={owner ? "End this challenge" : "Leave this challenge"} variant="ghost">
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="sure" value="yes" className="h-6 w-6" /><span>{owner ? "Yes, end it for everyone. The scores go away." : "Yes, take me out of it."}</span></label>
      </ActionForm>
    </Frame>
  );
}
