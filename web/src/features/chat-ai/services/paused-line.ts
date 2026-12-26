import "server-only";
import { getLang, getT } from "@core/i18n/server";
import { memberLine } from "@core/policy/member-lines";

/** The line under a switched-off chat box: Admin's words, or the app's translation for a member who reads another language. */
export async function pausedLine(): Promise<string> {
  return (await getLang()) === "en" ? memberLine("chat_line_ai_paused") : (await getT())("chat.aiStopped");
}
