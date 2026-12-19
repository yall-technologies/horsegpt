import "server-only";
import { AI_SEND_DESCRIBE, AI_SEND_SPEC, aiSendInput, type AiSendInput } from "../domain/ai-send-spec";
import { aiSendTarget } from "./ai-send-target";
import { aiToolOn } from "./ai-tool-on";
import { openChat } from "./open-chat";
import { openThread } from "./open-thread";
import { sendMessage } from "./send-message";
import { sendPageUpdate } from "./send-page-update";

// The chat's "send a message" action, in the shape HorseGPT chat's action list takes. preview() only finds who it goes
// to and writes the card's sentence; run() is called only after the member taps Send on that card.
const OFF = "Sending messages from the chat is turned off right now. Open Messages to send it yourself.";
type Done = { ok: true; summary: string; result: Record<string, unknown>; link?: string } | { ok: false; error: string };

export const aiSendMessageAction = {
  ...AI_SEND_SPEC,
  describe: AI_SEND_DESCRIBE,
  input: aiSendInput,
  preview: async (a: AiSendInput): Promise<string | { error: string }> => {
    if (!(await aiToolOn())) return { error: OFF };
    const t = await aiSendTarget(a);
    if ("error" in t) return t;
    const who = t.where === "page_followers" ? `everyone who follows ${t.name}` : t.name;
    return `Send to ${who}: "${a.text}"`;
  },
  run: async (a: AiSendInput): Promise<Done> => {
    if (!(await aiToolOn())) return { ok: false, error: OFF };
    const t = await aiSendTarget(a);
    if ("error" in t) return { ok: false, error: t.error };
    if (t.where === "page_followers") {
      const u = await sendPageUpdate(t.id, a.text, false, null);
      return u.ok ? { ok: true, summary: `Sent to ${u.data.in_app_count} followers of ${t.name}`, result: { message: u.data.message_id }, link: `/messages/p/${t.id}` }
        : { ok: false, error: u.error };
    }
    const thread = t.where === "person" ? await openThread(t.id) : await openChat("group", t.id);
    if (!thread.ok) return { ok: false, error: thread.error };
    const s = await sendMessage(thread.data, a.text);
    return s.ok ? { ok: true, summary: `Sent to ${t.name}`, result: { message: s.data, thread: thread.data }, link: `/messages/${thread.data}` }
      : { ok: false, error: s.error };
  },
};
