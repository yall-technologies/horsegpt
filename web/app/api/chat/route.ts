import { chatRoute } from "@features/chat-ai/server";

export const maxDuration = 120;
export async function POST(req: Request) {
  return chatRoute(req);
}
