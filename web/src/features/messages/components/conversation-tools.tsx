import Link from "next/link";
import { notifyLevel } from "../services/notify-level";
import { translateLanguages } from "../services/translate-languages";
import { mediaSwitches } from "../services/media-switches";
import { catchUpState } from "../services/catch-up-state";
import { NoAiForm } from "./no-ai-form";
import { SpamFolderForm } from "./spam-folder-form";
import { spamState } from "../services/spam-state";
import { foldersList } from "../services/folders-list";
import { AlertLevelForm } from "./alert-level-form";
import { TranslateForm } from "./translate-form";
import { ProtectForms } from "./protect-forms";
import { ContactNoteForm } from "./contact-note-form";

// "Chat info" for one conversation: alerts, translate, No AI, disappearing timer, sealed chat, spam and folders, and the
// media tab, folded under the header.
export async function ConversationTools({ threadId, auto, showTranslate, otherId }: { threadId: string; auto: string | null; showTranslate: boolean; otherId?: string }) {
  const [level, languages, media, ai] = await Promise.all([notifyLevel(threadId), showTranslate ? translateLanguages() : Promise.resolve([]), mediaSwitches(), catchUpState(threadId)]);
  const [spam, folders] = await Promise.all([spamState(threadId), foldersList()]);
  return (
    <details className="rounded-[14px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Chat info</summary>
      <div className="grid gap-3 pb-3">
        <AlertLevelForm threadId={threadId} level={level} />
        {ai.aiOk && <TranslateForm threadId={threadId} current={auto} languages={languages} />}
        {ai.noAiChoice && <NoAiForm threadId={threadId} noAi={!ai.aiOk} />}
        <ProtectForms threadId={threadId} otherId={otherId} />
        {otherId && <ContactNoteForm threadId={threadId} userId={otherId} />}
        <SpamFolderForm threadId={threadId} spam={spam} folders={folders} />
        <Link href={`/messages/${threadId}/info`} className="inline-flex min-h-12 items-center font-semibold">People, tags and welcome note</Link>
        {media.mediaTab && <Link href={`/messages/${threadId}/media`} className="inline-flex min-h-12 items-center font-semibold">Photos, files and links</Link>}
      </div>
    </details>
  );
}
