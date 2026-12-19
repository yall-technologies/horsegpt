import "server-only";
import { call } from "./call";
import { switchOn } from "./switch-on";

// What the AI pieces of one chat may show for me (horsegpt.dm_catch_up_state + switches): the Catch me up card,
// Help me write, @HorseGPT and photo stickers all stop when the chat is marked No AI. Read it before the page marks
// the chat read: since is my read mark from then, so Catch me up still finds what I missed.
export type AiChatState = { aiOk: boolean; summariesOn: boolean; unread: number; offer: boolean; since: string | null; helpWrite: boolean; ask: boolean; stickers: boolean; noAiChoice: boolean };

export async function catchUpState(thread: string): Promise<AiChatState> {
  const [r, helpWrite, ask, stickers, noAiChoice] = await Promise.all([
    call<{ ai_ok: boolean; summaries_on: boolean; unread: number; offer: boolean; since: string | null }[]>("dm_catch_up_state", { p_thread: thread }),
    switchOn("messages_help_write_on"), switchOn("messages_ask_horsegpt_on"), switchOn("messages_ai_stickers_on"), switchOn("messages_no_ai_on"),
  ]);
  const s = r.ok ? r.data[0] : undefined;
  const aiOk = Boolean(s?.ai_ok);
  return { aiOk, summariesOn: Boolean(s?.summaries_on), unread: s?.unread ?? 0, offer: Boolean(s?.offer), since: s?.since ?? null, helpWrite: aiOk && helpWrite, ask: aiOk && ask, stickers: aiOk && stickers, noAiChoice };
}
