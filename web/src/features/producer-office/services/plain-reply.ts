import "server-only";
import { NextResponse } from "next/server";

export const plainReply = (words: string, status: number) => new NextResponse(words, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
