import "server-only";
import type { Message } from "./list-messages";
import { pagePlusReads } from "./page-plus-reads";
import { pagePlusTool } from "./page-plus-tool";
import { threadLinks } from "./thread-links";
import { autoTranslate } from "./auto-translate";
import { translateMessages } from "./translate-messages";
import { switchOn } from "./switch-on";

// What a page channel screen shows beside each update: its questions, file links, and (for a follower who turned on
// auto-translate here) the translation, kept per language so the next follower doesn't wait or pay for it again.
export async function pageUpdateExtras(threadId: string, rows: Message[], follower: boolean) {
  const ids = rows.map((m) => m.id);
  const lang = follower && (await switchOn("messages_page_translate_on")) ? await autoTranslate(threadId) : null;
  const [reads, links] = await Promise.all([pagePlusReads({ questions: ids, translations: lang ? { ids, lang } : undefined }), threadLinks(rows)]);
  const translations = reads.translations;
  if (lang) {
    const missing = rows.filter((m) => m.body && !translations.has(m.id)).map((m) => m.id);
    const fresh = await translateMessages(missing, lang);
    for (const [id, body] of fresh) {
      translations.set(id, body);
      await pagePlusTool("keep_translation", { message: id, lang, text: body });
    }
  }
  return { questions: reads.questions, translations, links, lang };
}
