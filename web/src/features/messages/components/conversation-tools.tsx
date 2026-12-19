import Link from "next/link";
import { notifyLevel } from "../services/notify-level";
import { translateLanguages } from "../services/translate-languages";
import { mediaSwitches } from "../services/media-switches";
import { AlertLevelForm } from "./alert-level-form";
import { TranslateForm } from "./translate-form";

// "Chat info" for one conversation: alerts, translate and the media tab, folded away under the header.
export async function ConversationTools({ threadId, auto, showTranslate }: { threadId: string; auto: string | null; showTranslate: boolean }) {
  const [level, languages, media] = await Promise.all([notifyLevel(threadId), showTranslate ? translateLanguages() : Promise.resolve([]), mediaSwitches()]);
  return (
    <details className="rounded-[14px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Chat info</summary>
      <div className="grid gap-3 pb-3">
        <AlertLevelForm threadId={threadId} level={level} />
        <TranslateForm threadId={threadId} current={auto} languages={languages} />
        <Link href={`/messages/${threadId}/info`} className="inline-flex min-h-12 items-center font-semibold">People, tags and welcome note</Link>
        {media.mediaTab && <Link href={`/messages/${threadId}/media`} className="inline-flex min-h-12 items-center font-semibold">Photos, files and links</Link>}
      </div>
    </details>
  );
}
