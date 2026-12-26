import { saveReview } from "../actions/save-review";
import { dropReview } from "../actions/drop-review";
import type { BizTerms } from "../data/terms";
import type { Review } from "../domain/types";
import { BizForm } from "./biz-form";
import { AreaField, PhotoField, TextField, TickField } from "./fields";
import { Fold } from "./frame";
import { StarPicker } from "./stars";

const [BODY_MAX, WHAT_MAX] = [2000, 80];
/** One review a member, which they can change or take down. */
export function ReviewForm({ page, listing, terms, mine, points }: { page?: string; listing?: string; terms: BizTerms; mine?: Review; points?: Record<string, number> }) {
  return (
    <Fold title={mine ? "Change my review" : "Write a review"}>
      <BizForm action={saveReview} submit={mine ? "Save my review" : "Post my review"} hidden={{ page, listing }}>
        <StarPicker name="stars" legend="Overall" picked={mine?.stars} />
        {terms.choices("review_point").map(([k, l]) => <StarPicker key={k} name={`point_${k}`} legend={l} picked={points?.[k]} optional />)}
        <TickField name="recommends" label="I'd recommend them" defaultChecked={mine?.recommends ?? true} />
        <TextField label="What they did for you" optional name="what" maxLength={WHAT_MAX} defaultValue={mine?.what ?? ""} placeholder="Trim, lesson, hauling" />
        <AreaField label="How did it go" optional name="body" maxLength={BODY_MAX} defaultValue={mine?.body ?? ""} hint="Say what happened. Leave out phone numbers and other people's names." />
        <PhotoField />
      </BizForm>
      {mine && page && <BizForm action={dropReview} submit="Take my review down" sure="Tap again to take it down" hidden={{ page }} variant="ghost" after="done" />}
    </Fold>
  );
}
