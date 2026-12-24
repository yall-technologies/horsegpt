import { requireApiMember } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";

const MAX_BODY = 1000;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const refused = () => Response.json({ error: "That error wasn't saved." }, { status: BAD_REQUEST });

// An error on a member's own screen. The database checks every part and the hourly limit.
export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  if (denied) return denied;
  const text = await req.text();
  if (text.length > MAX_BODY) return refused();
  try {
    const { print, area, title } = JSON.parse(text) as Record<string, unknown>;
    const sb = await supabaseServer();
    const { error } = await sb.rpc("error_note", { p_print: String(print), p_area: String(area), p_title: String(title) });
    return error ? refused() : new Response(null, { status: NO_CONTENT });
  } catch { return refused(); }
}
