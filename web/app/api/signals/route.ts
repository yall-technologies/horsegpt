import { requireApiMember } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";

const MAX_BODY = 20_000;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;

// The app's own speed and error counts, sent once a minute. The database checks every row and the hourly limit.
export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  if (denied) return denied;
  const text = await req.text();
  let rows: unknown = null;
  try { rows = text.length <= MAX_BODY ? JSON.parse(text) : null; } catch { rows = null; }
  if (!Array.isArray(rows)) return Response.json({ error: "Send a list of counts." }, { status: BAD_REQUEST });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("signals_note", { p_rows: rows });
  return error ? Response.json({ error: "Those counts weren't saved." }, { status: BAD_REQUEST }) : new Response(null, { status: NO_CONTENT });
}
