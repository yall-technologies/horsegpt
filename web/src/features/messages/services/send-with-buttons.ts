import "server-only";
import { MAX_BUTTONS, isChatButton, type ChatButton } from "../domain/button";
import { call } from "./call";

// Other apps' door for a message with buttons (Make offer, Book, RSVP, Pay, Open) that open the owning app
// (horsegpt.dm_send_buttons: every send rule, buttons checked again by the database). Messages keeps no money.
export function sendWithButtons(threadId: string, body: string, buttons: ChatButton[], card: { kind: "animal" | "profile"; id: string } | null = null) {
  if (buttons.length > MAX_BUTTONS || !buttons.every(isChatButton)) return Promise.resolve({ ok: false as const, error: "Those buttons can't be sent." });
  return call<string>("dm_send_buttons", { p_thread: threadId, p_body: body, p_buttons: buttons, p_card: card });
}
