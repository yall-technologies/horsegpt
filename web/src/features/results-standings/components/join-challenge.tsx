import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { day } from "@/components/results/format";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { joinChallenge } from "../actions/join-challenge";
import { peekChallenge } from "../data/challenges";
import { readSide, sideText } from "../domain/compare-side";
import { ChallengePoints } from "./challenge-points";
import { NameSearch } from "./name-search";

/** What a challenge link opens: what it is, then pick a horse or rider and join. */
export async function JoinChallenge({ code, q, side: said, name }: { code: string; q: string; side: string | undefined; name: string | undefined }) {
  const c = await peekChallenge(code);
  if (c === null) return <ErrorState title="This challenge didn't load" body="Try again in a minute." />;
  if (!c) return <EmptyState icon="trophy" title="This challenge is gone" body="It was ended, or the link is cut off. Ask for a new one." action={{ label: "My challenges", href: "/results/challenges" }} />;
  const held = readSide([c.held_kind, c.held_src, c.held_ref].join(":"));
  const side = held ?? readSide(said);
  const named = held ? c.held_name : name;
  const here = `/results/challenges?join=${encodeURIComponent(code)}`;
  return (
    <section aria-labelledby="join-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="join-h" className="long-text">{c.name}</h2>
      <p className="num">{day(c.starts_on)} to {day(c.ends_on)}</p>
      <p><span className="text-muted">Joined so far:</span> <strong className="num">{c.people}</strong></p>
      <ChallengePoints p={c} />
      {c.joined && <p><Link href={`/results/challenges/${c.id}`} className="inline-flex min-h-12 items-center font-semibold underline">You are in. See the scores</Link></p>}
      {!held && <p className="text-[15px] text-muted">Picks are held once it has started, so choose carefully.</p>}
      {side ? (
        <>
          <p><span className="text-muted">You score with:</span> <strong className="long-text">{named ?? side.ref}</strong></p>
          {held && c.joined ? <p className="text-[15px] text-muted">This challenge has started, so your pick can&apos;t change.</p>
            : <ActionForm action={joinChallenge} hidden={{ code, side: sideText(side), name: named ?? side.ref }} submit={held ? "Join again" : "Join"} />}
          {!held && <p><Link href={here} className="inline-flex min-h-12 items-center underline">Pick someone else</Link></p>}
        </>
      ) : <NameSearch q={q} label={c.joined ? "Score with another horse or rider" : "Which horse or rider scores for you?"} extra={{ join: code }} href={(s, n) => `${here}&${new URLSearchParams({ side: sideText(s), n })}`} />}
    </section>
  );
}
