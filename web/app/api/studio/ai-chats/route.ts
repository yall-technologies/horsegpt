import { NextResponse } from "next/server";
import { requireApiAdmin } from "@core/supabase/api-guard";
import { readAdminAiChats } from "@features/admin-studio/server";

export async function GET(request: Request) {
  const { denied } = await requireApiAdmin();
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId");
  const failedOnly = searchParams.get("failedOnly") === "1" || searchParams.get("failedOnly") === "true";
  const redactParam = searchParams.get("redact");
  const redact = redactParam !== "0" && redactParam !== "false";
  const limitRaw = searchParams.get("limit");
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const payload = await readAdminAiChats({ conversationId, failedOnly, redact, limit });
  return NextResponse.json(payload, {
    headers: { "cache-control": "private, no-store" },
  });
}
