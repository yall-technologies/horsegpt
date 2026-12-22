import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { undoChatRoute } from "@features/chat-ai/server";

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return undoChatRoute(req);
}
