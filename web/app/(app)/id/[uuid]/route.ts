import { NextResponse, type NextRequest } from "next/server";
import { HTTP_PERMANENT_REDIRECT, isUuid } from "@core/graph/canonical-slugs";
import { resolveUuidPermalink } from "@core/graph/resolve-canonical-slug";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ uuid: string }> },
) {
  const { uuid } = await context.params;
  if (!isUuid(uuid)) {
    return NextResponse.json({ error: "Invalid entity UUID" }, { status: 400 });
  }

  const resolved = await resolveUuidPermalink(uuid);
  if (!resolved) {
    return NextResponse.json({ error: "Entity not found" }, { status: 404 });
  }

  const target = new URL(resolved.location, request.url);
  return NextResponse.redirect(target, HTTP_PERMANENT_REDIRECT);
}
