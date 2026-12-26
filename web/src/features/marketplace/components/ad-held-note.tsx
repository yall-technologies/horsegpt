/** Plain words for an ad nobody else can see yet. */
export function AdHeldNote({ parentOk, hidden }: { parentOk: string | null | undefined; hidden: boolean }) {
  return (
    <>
      {parentOk === "waiting" && <p role="note" className="notice">A parent has to say yes before this ad shows. Nobody else can see it yet.</p>}
      {parentOk === "no" && <p role="note" className="notice">Your parent said no to this ad. Change the ad to ask again.</p>}
      {hidden && <p role="note" className="notice">Hidden while HorseGPT looks at reports about it. Nobody else can see it right now.</p>}
    </>
  );
}
