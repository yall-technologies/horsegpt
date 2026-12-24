import { requireApiMember } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";

const NO_CONTENT = 204;
const NOT_SAVED = 503;

// The member opened the app today. The database keeps one row a day, however often this is called.
export async function POST() {
  const { denied } = await requireApiMember();
  if (denied) return denied;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("note_active_day");
  return error ? Response.json({ error: "Today wasn't counted." }, { status: NOT_SAVED }) : new Response(null, { status: NO_CONTENT });
}
