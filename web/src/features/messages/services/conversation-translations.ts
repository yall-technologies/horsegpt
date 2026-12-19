import "server-only";
import { getLang } from "@core/i18n/server";
import type { Message } from "./list-messages";
import { autoTranslate } from "./auto-translate";
import { translateMessages } from "./translate-messages";

// Translations for one screen: every other member's message when auto-translate is on, or the one message I tapped
// Translate on (into my auto-translate language, else the app's language). Nothing is stored.
export async function conversationTranslations(threadId: string, rows: Message[], tapped: string | undefined, on: { translate: boolean; auto: boolean }) {
  const auto = on.auto ? await autoTranslate(threadId) : null;
  const ids = auto ? rows.filter((m) => !m.from_me && m.body).map((m) => m.id)
    : on.translate && tapped && rows.some((m) => m.id === tapped) ? [tapped] : [];
  const lang = auto ?? (await getLang());
  return { auto, translations: await translateMessages(ids, lang) };
}
