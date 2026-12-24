import "server-only";
import { NextResponse } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Answers with something read about one event. Row security decides who may see it; null means not found or not readable. */
export async function eventAnswer(params: Promise<{ id: string }>, read: (eventId: string) => Promise<object | null>): Promise<NextResponse> {
  const { id } = await params;
  const found = UUID.test(id) ? await read(id) : null;
  return found ? NextResponse.json(found, { headers: { "cache-control": "private, no-store" } })
    : NextResponse.json({ error: "That event can't be read." }, { status: 404 });
}
