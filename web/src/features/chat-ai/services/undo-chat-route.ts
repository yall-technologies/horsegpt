import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { undoSafeWrite } from "../domain/tool-tiers";
import { undoAgentRow } from "./undo-agent-row";

export async function undoChatRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null) as { id?: string } | null;
  if (!body?.id) return NextResponse.json({ error: "Need the undo id." }, { status: 400 });
  const result = await undoAgentRow(await supabaseServer(), body.id, me.userId);
  if (!result.ok) return NextResponse.json({ error: "Nothing to undo." }, { status: 409 });
  const restored = undoSafeWrite({
    tool_key: body.id,
    before_json: (result.before ?? {}) as Record<string, unknown>,
    after_json: {},
    status: "done",
  });
  return NextResponse.json({ ok: true, before: result.before ?? restored.state });
}
