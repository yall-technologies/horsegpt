import "server-only";
import { call } from "./call";

export const setAutoTranslate = (threadId: string, lang: string | null) =>
  call<null>("dm_auto_translate_set", { p_thread: threadId, p_lang: lang });
