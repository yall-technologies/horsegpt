import { suggestFix } from "../actions/visitor-actions";
import { FIXES } from "../domain/words";
import { BizForm } from "./biz-form";
import { PickField, TextField } from "./fields";
import { Fold } from "./frame";

const [SAID_MAX, NOTE_MAX] = [300, 500];
/** Anybody can say what's wrong on a page. The business or staff look at it before it changes. */
export function FixForm({ page, listing }: { page?: string; listing?: string }) {
  return (
    <Fold title="Something wrong here? Suggest a fix">
      <BizForm action={suggestFix} submit="Send the fix" hidden={{ page, listing }} variant="secondary" after="done">
        <PickField label="What needs fixing" name="field" options={FIXES} any="Pick one" />
        <TextField label="What it should say" name="said" maxLength={SAID_MAX} hint="Leave this empty if the business is closed for good." />
        <TextField label="How do you know" optional name="note" maxLength={NOTE_MAX} />
      </BizForm>
    </Fold>
  );
}
