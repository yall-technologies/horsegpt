import Link from "next/link";

/** Plain words for an ad nobody else can see yet. */
export function AdHeldNote({ parentOk, held, taken }: { parentOk: string | null | undefined; held: boolean; taken: boolean }) {
  return (
    <>
      {parentOk === "waiting" && <p role="note" className="notice">A parent has to say yes before this ad shows. Nobody else can see it yet.</p>}
      {parentOk === "no" && <p role="note" className="notice">Your parent said no to this ad. Change the ad to ask again.</p>}
      {parentOk === "no_parent" && <p role="note" className="notice">This ad is hidden because no parent or guardian is linked to your account. Link one, then change the ad to ask them.</p>}
      {taken && <p role="note" className="notice">HorseGPT staff took this ad down, so it can&rsquo;t go back up. <Link href="/safety#hidden" className="underline">Ask for a second look</Link></p>}
      {held && !taken && <p role="note" className="notice">Hidden while HorseGPT looks at reports about it. Nobody else can see it right now.</p>}
    </>
  );
}
