import { NextResponse } from "next/server";
import { getSwitches } from "@core/switches/get-switches";
import { chatRoute } from "@features/chat-ai/server";
import { PUBLIC_CHAT_ROUTE } from "@features/open-ag";
import { withPartnerKey } from "@features/open-ag/server";

const UNAVAIL = 503;

export async function POST(req: Request) {
  if ((await getSwitches()).stopAi) {
    return NextResponse.json({ error: "HorseGPT's AI is paused right now. Your chats and records are still here." }, { status: UNAVAIL });
  }
  return withPartnerKey(req, PUBLIC_CHAT_ROUTE, (userId) => chatRoute(req, { userId }));
}
