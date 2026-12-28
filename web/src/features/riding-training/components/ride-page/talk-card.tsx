import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ErrorState } from "@core/ui/error-state";
import { longDate, ymdIn } from "@/lib/care-dates";
import { rideCommentDeleteAction } from "../../actions/ride-comment-delete";
import { rideTalk } from "../../data/ride-talk";
import { clock } from "../../domain/ride-core";
import { ReportForm } from "@features/trust-safety";
import { CommentForm } from "./comment-form";
import { KudosButton } from "./kudos-button";

/** Kudos and comments under one ride. */
export async function TalkCard({ logId, myRide, hasReplay, tz }: { logId: string; myRide: boolean; hasReplay: boolean; tz: string }) {
  const talk = await rideTalk(logId, myRide);
  return (
    <Card className="grid gap-3">
      <h2>Kudos and comments</h2>
      {talk.failed ? <ErrorState title="The comments didn't load." body="Reload the page to try again." /> : (
        <>
          {myRide ? <p>{talk.kudos} said well done</p> : <KudosButton logId={logId} given={talk.iGave} count={talk.kudos} about="this ride" />}
          {talk.comments.length === 0 ? <p className="text-muted">No comments yet. Say what you noticed about this ride.</p> : (
            <ul className="grid gap-3" aria-label="Comments">
              {talk.comments.map((c) => (
                <li key={c.id} className="grid gap-1 border-t border-line pt-3">
                  <p className="text-[14px] text-muted"><span className="font-semibold text-ink">{c.name}</span> · {longDate(ymdIn(new Date(c.created_at), tz))}{c.at_ms !== null && ` · at ${clock(c.at_ms)} in the ride`}</p>
                  <p className="whitespace-pre-wrap long-text">{c.body}</p>
                  {c.canDelete && (
                    <form action={rideCommentDeleteAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <ConfirmButton label="Delete comment" confirmLabel="Tap again to delete" className="btn btn-secondary" />
                    </form>
                  )}
                  {!c.mine && <ReportForm kind="member" id={c.userId} what={`this comment by ${c.name}`} />}
                </li>
              ))}
            </ul>
          )}
          <CommentForm logId={logId} hasReplay={hasReplay} />
        </>
      )}
    </Card>
  );
}
