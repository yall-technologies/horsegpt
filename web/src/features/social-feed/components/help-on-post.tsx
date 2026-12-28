import { buttonClass } from "@core/ui/button";
import { helpRead } from "../actions/help-read";
import { HELP_LANGUAGES } from "../domain/help";
import { QuickForm } from "./quick-form";

/** AI help for reading: the post in another language, or its comments in a few lines. */
export function HelpOnPost({ post, comments, words }: { post: string; comments: number; words: boolean }) {
  if (!words && !comments) return null;
  return (
    <details className="rounded-[14px] border border-line bg-card px-4"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">Translate or sum up</summary>
      <div className="grid gap-4 pb-4">
        {words && <QuickForm action={helpRead} hidden={{ post, what: "translate" }} className="[&_[role=status]]:whitespace-pre-line [&_[role=status]]:text-[16px] [&_[role=status]]:text-ink"><label htmlFor="help-lang" className="text-[15px]">This post in</label>
          <div className="flex gap-2"><select id="help-lang" name="language" className="input min-h-12 min-w-0 flex-1">{HELP_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}</select><button type="submit" className={buttonClass("secondary", "sm")}>Translate</button></div></QuickForm>}
        {comments > 0 && <QuickForm action={helpRead} hidden={{ post, what: "summary" }} className="[&_[role=status]]:whitespace-pre-line [&_[role=status]]:text-[16px] [&_[role=status]]:text-ink"><button type="submit" className={buttonClass("secondary", "sm", "justify-self-start")}>Sum up the comments</button></QuickForm>}
        <p className="text-[14.5px] text-muted">Written by AI. It can be wrong.</p>
      </div></details>
  );
}
