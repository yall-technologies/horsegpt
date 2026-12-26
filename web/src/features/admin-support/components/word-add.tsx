import { wordSetAction } from "../services/word-set-action";
import { ReasonForm } from "./reason-form";

export function WordAdd() {
  return (
    <ReasonForm action={wordSetAction} hidden={{}} idPrefix="word-add" reasonLabel="Why (saved in the log)"
      buttons={[{ value: "stop", label: "Stop the post", variant: "primary" }, { value: "flag", label: "Flag it for staff" }]}>
      <div className="field">
        <label htmlFor="word-add-words">Word or short phrase</label>
        <input id="word-add-words" name="words" className="input" required minLength={2} maxLength={80} autoCapitalize="none" autoComplete="off" aria-describedby="word-add-hint" />
        <span id="word-add-hint" className="hint">Stop the post: it can&rsquo;t be saved. Flag it for staff: it goes up and shows in Reports. Typing a word already listed changes what it does.</span>
      </div>
    </ReasonForm>
  );
}
