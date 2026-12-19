import { notifyLevel } from "../services/notify-level";
import { translateLanguages } from "../services/translate-languages";
import { AlertLevelForm } from "./alert-level-form";
import { TranslateForm } from "./translate-form";

// "Alerts and translate" for one conversation, folded away under the header.
export async function ConversationTools({ threadId, auto, showTranslate }: { threadId: string; auto: string | null; showTranslate: boolean }) {
  const [level, languages] = await Promise.all([notifyLevel(threadId), showTranslate ? translateLanguages() : Promise.resolve([])]);
  return (
    <details className="rounded-[14px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Alerts and translate</summary>
      <div className="grid gap-3 pb-3">
        <AlertLevelForm threadId={threadId} level={level} />
        <TranslateForm threadId={threadId} current={auto} languages={languages} />
      </div>
    </details>
  );
}
