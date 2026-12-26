import { requireApiMember } from "@core/supabase/api-guard";
import { getChatUpdate } from "@features/messages/server";
import type { NextRequest } from "next/server";

/** What an open chat asks every few seconds. The database decides again who may read it. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { denied } = await requireApiMember();
  return denied ?? getChatUpdate(req, ctx);
}
