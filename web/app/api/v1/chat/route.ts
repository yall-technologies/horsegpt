import { NextResponse } from "next/server";
import { getSwitches } from "@core/switches/get-switches";
import { chatRoute } from "@features/chat-ai/server";

export async function POST(req: Request) {
  if ((await getSwitches()).stopAi) {
    return NextResponse.json({ error: "HorseGPT's AI is paused right now. Your chats and records are still here." }, { status: 503 });
  }
  return chatRoute(req);
}
