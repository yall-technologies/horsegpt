import { autoTranslateAction } from "../actions/auto-translate-action";
import { languageName } from "../domain/translation";

// Auto-translate for this conversation: off, or into one of Admin's languages. Saved on tap.
export function TranslateForm({ threadId, current, languages }: { threadId: string; current: string | null; languages: string[] }) {
  if (languages.length === 0) return null;
  return (
    <form action={autoTranslateAction} className="flex flex-wrap items-center gap-2 text-[14.5px]">
      <input type="hidden" name="thread" value={threadId} />
      <label htmlFor={`tr-${threadId}`} className="font-semibold">Auto-translate</label>
      <select id={`tr-${threadId}`} name="lang" defaultValue={current ?? ""} className="input min-h-11 w-auto">
        <option value="">Off</option>
        {languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
      </select>
      <button type="submit" className="btn btn-secondary min-h-11">Save</button>
    </form>
  );
}
