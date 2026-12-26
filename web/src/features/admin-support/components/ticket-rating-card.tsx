import { Card, ErrorState } from "@core/ui";
import { RATING_WORD } from "../domain/desk-view";
import { myRating } from "../server/support-desk";
import { NotOnYet } from "./bits";
import { TicketRating } from "./ticket-rating";

// Shown on a closed message: the question while it can still be answered, and the answer already given.
export async function TicketRatingCard({ id }: { id: string }) {
  const res = await myRating(id);
  if (res.state === "missing") return <NotOnYet what="Rating our help" />;
  if (res.state === "error") return <ErrorState title="The rating didn't load" body="Reload the page to try again." />;
  const r = res.rows[0];
  if (!r || (!r.can_rate && !r.rating)) return null;
  return (
    <Card className="grid gap-3">
      {r.rating && <p><span>Your answer:</span> <strong>{RATING_WORD[r.rating]}</strong></p>}
      {r.can_rate && <TicketRating id={id} rating={r.rating} />}
    </Card>
  );
}
