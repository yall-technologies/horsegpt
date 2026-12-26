import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/social-core";
import type { ChatUpdate } from "../domain/types";
import { chatHead } from "./chat-head";
import { chatMessages } from "./chat-messages";
import { chatPulse } from "./chat-pulse";
import { sendDue } from "./send-due";
import { chatRules } from "./rules";
import { rows } from "./rows";

const json = (body: ChatUpdate | { error: string }, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** What an open chat asks every few seconds: a small answer when nothing changed, the newest messages when something did. ?before= loads older ones. */
export async function getChatUpdate(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "That chat link is not valid." }, 400);
  const { since, before } = Object.fromEntries(req.nextUrl.searchParams);
  if (!before) await sendDue();
  const pulse = await chatPulse(id);
  if (!before && since === (pulse.changed_at ?? "")) return json({ pulse });
  const [{ head }, rules] = await Promise.all([chatHead(id), chatRules()]);
  if (!head) return json({ error: "This conversation isn't here." }, 404);
  const { list } = await chatMessages(id, { before, limit: rules.shown, cover: head.covers_contacts });
  if (!before && !head.blocked) await rows("msg_read", { p_chat: id });
  return json({ pulse, messages: list, canSend: head.can_send });
}
