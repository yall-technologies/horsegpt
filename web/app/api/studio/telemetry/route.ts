import { NextResponse } from "next/server";
import { requireApiAdmin } from "@core/supabase/api-guard";
import { readStudioTelemetry } from "@features/admin-studio/server";

export async function GET() {
  const { denied } = await requireApiAdmin();
  if (denied) return denied;
  const snapshot = await readStudioTelemetry();
  return NextResponse.json(snapshot, {
    headers: { "cache-control": "private, no-store" },
  });
}
