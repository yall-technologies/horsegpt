"use client";
import { useActionState } from "react";
import { answerShareAction, askShareAction, type ReviewShareState } from "./review-actions";
import { Button } from "@core/ui";

const SAID: Record<string, string> = {
  pending: "Asked. It goes up as a post once they say yes.",
  approved: "They said yes. The post is up.",
  declined: "They'd rather not. Nothing was posted.",
};

// For Marketplace's review list (through Corral's door): the reviewed member asks to share a good review.
export function ShareReviewButton({ reviewId }: { reviewId: string }) {
  const [s, action, pending] = useActionState<ReviewShareState, FormData>(askShareAction, {});
  if (s.status) return <p role="status" className="text-[14.5px] font-semibold text-ok">{SAID[s.status] ?? SAID.pending}</p>;
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="review" value={reviewId} />
      <Button type="submit" size="sm" icon="share" disabled={pending} className="justify-self-start">{pending ? "Asking…" : "Share as a post"}</Button>
      {s.error && <p role="alert" className="text-[14.5px] text-error">{s.error}</p>}
    </form>
  );
}

// For the reviewer: yes posts it with you tagged; no leaves nothing.
export function AnswerReviewShare({ reviewId }: { reviewId: string }) {
  const [s, action, pending] = useActionState<ReviewShareState, FormData>(answerShareAction, {});
  if (s.status) return <p role="status" className="text-[14.5px] font-semibold text-ok">{s.status === "approved" ? "Posted, with you tagged." : "Nothing was posted."}</p>;
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input type="hidden" name="review" value={reviewId} />
      <Button type="submit" name="yes" value="1" size="sm" variant="primary" disabled={pending}>Yes, share it</Button>
      <Button type="submit" name="yes" value="0" size="sm" disabled={pending}>No thanks</Button>
      {s.error && <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p>}
    </form>
  );
}
