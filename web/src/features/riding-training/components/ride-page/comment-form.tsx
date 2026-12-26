"use client";
import { useActionState, useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { rideCommentAddAction } from "../../actions/ride-comment-add";
import type { FormResult } from "../../data/action-shared";
import { clock } from "../../domain/ride-core";
import { RIDE_COMMENT_CHARS } from "../../domain/social";
import { useMoment } from "./moment";

export function CommentForm({ logId, hasReplay }: { logId: string; hasReplay: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(rideCommentAddAction, null);
  const [pin, setPin] = useState(false);
  const { ms } = useMoment();
  const id = useId();
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={logId} />
      {pin && <input type="hidden" name="atMs" value={Math.round(ms)} />}
      <Field label="Add a comment" htmlFor={id}>
        <TextArea id={id} name="body" required maxLength={RIDE_COMMENT_CHARS} />
      </Field>
      {hasReplay && (
        <label className="flex min-h-12 items-center gap-3 font-semibold">
          <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} className="h-6 w-6 accent-teal" />
          At this moment in the ride ({clock(ms)})
        </label>
      )}
      <Button type="submit" variant="primary" className="justify-self-start" disabled={pending}>Post comment</Button>
      <FormNote result={result} />
    </form>
  );
}
