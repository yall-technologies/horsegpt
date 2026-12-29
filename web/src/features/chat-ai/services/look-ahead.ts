import "server-only";
import type { Me } from "@core/supabase/server";
import { isLang, type Lang } from "@core/i18n";
import { appRecordsFor, askedAbout } from "@features/uploads-documents/server";
import type { Citation } from "../domain/chat-types";
import { citer } from "../domain/source-numbers";
import { startTogether } from "../domain/start-together";
import type { Sb } from "../domain/tool-ctx";
import { aboutMember } from "./about-member";
import { runCenterRouter } from "./center-router-run";
import { notesForPrompt } from "./notes-for-prompt";
import { rulesFor } from "./rules-for";
import { savedResearchFor } from "./saved-research-for";

type Asked = {
  sb: Sb; me: Me; message: string; page: string; host: string; confirmed: boolean; citations: Citation[];
  /** The device's language, used until the member's own setting is known. */ lang: Lang;
  /** Asked through the public API: no signed-in member, so none of a member's records are read. */ api: boolean;
};

/** Everything an answer needs to know first, read side by side. Reads only, each through the same door as before: the
 *  member's own sign-in for their records, settings and notes. Call it only once every check that can refuse the question has passed. */
export function lookAhead({ sb, me, message, page, host, confirmed, citations, lang, api }: Asked) {
  const cite = citer(citations);
  const about = askedAbout(message);
  return startTogether({
    routed: () => runCenterRouter(sb, message, me.userId, me.isAdmin, confirmed, host, api, page).catch(() => null),
    // Language: the member's saved setting, else this device's choice.
    lang: async (): Promise<Lang> => {
      if (api) return lang;
      const { data } = await sb.rpc("settings_get");
      const saved = ((Array.isArray(data) ? data[0] : data) as { language?: string | null } | null)?.language;
      return isLang(saved) ? saved : lang;
    },
    notes: () => notesForPrompt(),
    // Horse wiki: HorseGPT's saved facts. Rules: loaded rulebook parts. Both get their source numbers after the member's own records,
    // so those records read the same in every question and the AI's provider can reuse them.
    saved: () => savedResearchFor(message).catch(() => null),
    rules: async () => (!api ? rulesFor(sb, message).catch(() => []) : []),
    // App records: the horse named by the "Ask about this horse" button.
    appRecords: async () => (!api && about ? appRecordsFor(sb, about, cite).catch(() => null) : null),
    mine: async () => (!api ? aboutMember(sb, me.userId, cite).catch(() => null) : null),
  });
}
