import { buttonClass } from "@core/ui";
import { pagePlusAction } from "../actions/page-plus-action";

// Two small page forms: a follower suggests a post to the page team; the team asks followers a question (choices one
// per line, or none for open answers).
export function SuggestForm({ page, name }: { page: string; name: string }) {
  return (
    <form action={pagePlusAction} className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
      <input type="hidden" name="page" value={page} /><input type="hidden" name="tool" value="suggest" />
      <label className="grid gap-1 font-semibold">Suggest a post to {name}
        <textarea name="text" rows={2} required className="input font-normal" placeholder="A photo idea, a result, news for followers" />
      </label>
      <button type="submit" className={buttonClass("secondary", "md", "min-h-12 justify-self-start")}>Send suggestion</button>
    </form>
  );
}

export function AskForm({ page }: { page: string }) {
  return (
    <form action={pagePlusAction} aria-label="Ask followers a question" className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
      <input type="hidden" name="page" value={page} /><input type="hidden" name="tool" value="ask" />
      <h2 className="text-[18px]">Ask followers a question</h2>
      <label className="grid gap-1 font-semibold">Question<input name="text" required className="input font-normal" /></label>
      <label className="grid gap-1 font-semibold">Choices, one per line
        <textarea name="choices" rows={3} className="input font-normal" />
        <span className="text-[13.5px] font-normal text-muted">Leave empty to let followers write their own answer.</span>
      </label>
      <button type="submit" className={buttonClass("secondary", "md", "min-h-12 justify-self-start")}>Ask</button>
    </form>
  );
}
