"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { savePageReply } from "../../actions/save-page-reply";
import { Said } from "../parts/said";

const LABEL_MAX = 60;
const WORDS_MAX = 200;
export function ReplyForm({ page, max }: { page: string; max: number }) {
  const [r, run, busy] = useActionState(savePageReply, {});
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="page" value={page} />
      <div className="field"><label htmlFor="r-l">Short name</label><input id="r-l" name="label" required maxLength={LABEL_MAX} placeholder="For example: Lesson prices" className="input" /></div>
      <div className="field"><label htmlFor="r-b">Reply</label><textarea id="r-b" name="body" required maxLength={max} rows={2} className="input" /></div>
      <div className="field"><label htmlFor="r-w">Answer by itself to these words (optional)</label><input id="r-w" name="words" maxLength={WORDS_MAX} placeholder="price, cost, how much" className="input" /></div>
      <Said r={r} /><Button type="submit" disabled={busy} className="justify-self-start">Add reply</Button>
    </form>
  );
}
