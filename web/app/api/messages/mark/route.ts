import { loadChatMark } from "@features/messages/server";
import { requireApiMember } from "@core/supabase/api-guard";
import { isUuid } from "@/lib/social-core";

const NOT_FOUND = 404;

// GET ?chat=<id>: a short mark that changes when that chat has something new; without a chat, the whole inbox.
export async function GET(req: Request) {
  const { denied } = await requireApiMember();
  if (denied) return denied;
  const chat = new URL(req.url).searchParams.get("chat");
  const mark = chat === null || isUuid(chat) ? await loadChatMark(chat) : null;
  return mark ? Response.json(mark, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "That chat isn't here." }, { status: NOT_FOUND });
}
