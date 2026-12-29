import "server-only";
import { NextResponse } from "next/server";

export const csvReply = (body: string, name: string) => new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
