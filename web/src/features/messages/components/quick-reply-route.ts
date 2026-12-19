import { NextResponse } from "next/server";
import { isUuid } from "../domain/is-uuid";
import { sendMessage } from "../services/send-message";
import { switchOn } from "../services/switch-on";

const BODY_MAX = 4000;

// POST /api/messages/reply  {thread, body, clientId}: Reply from a message alert (the alerts list, and the phone
// alert's Reply box through the app's service worker). Signed-in member only, JSON from this site only; every chat
// rule is the database's (dm_send_v2). The phone-made id keeps a retried reply from doubling.
export async function quickReplyRoute(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!req.headers.get("content-type")?.includes("application/json")) return NextResponse.json({ error: "Send JSON" }, { status: 415 });
  if (!(await switchOn("messages_quick_reply_on"))) return NextResponse.json({ error: "Reply from alerts is off" }, { status: 404 });
  const input = (await req.json().catch(() => null)) as { thread?: unknown; body?: unknown; clientId?: unknown } | null;
  const thread = typeof input?.thread === "string" ? input.thread : "";
  const body = typeof input?.body === "string" ? input.body.trim().slice(0, BODY_MAX) : "";
  const clientId = typeof input?.clientId === "string" && isUuid(input.clientId) ? input.clientId : null;
  if (!isUuid(thread) || !body) return NextResponse.json({ error: "Write a reply first." }, { status: 400 });
  const r = await sendMessage(thread, body, clientId);
  return r.ok ? NextResponse.json({ id: r.data }) : NextResponse.json({ error: r.error }, { status: 400 });
}
