import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { mapPoints } from "@/lib/directory";
import { DIRECTORY_KINDS, type DirectoryKind } from "@/lib/directory-core";

import { need } from "@core/data/need";
// GET /api/businesses/map?s=&w=&n=&e=&q=&state=&kind=&type=&group=&service=&discipline=&breed=&open=1
// Map points for the business directory inside the box the member is looking at (members only, like the directory).
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to see the map." }, { status: 401 });
  const u = new URL(req.url).searchParams;
  const num = (k: string) => { const v = Number(u.get(k)); return Number.isFinite(v) ? v : NaN; };
  const [s, w, n, e] = [num("s"), num("w"), num("n"), num("e")];
  if ([s, n].some((v) => !(Math.abs(v) <= 90)) || [w, e].some((v) => !(Math.abs(v) <= 180))) {
    return NextResponse.json({ error: "Move the map and try again." }, { status: 400 });
  }
  const kind = u.get("kind");
  const group = u.get("group");
  try {
    const points = await mapPoints({
      south: s, west: w, north: n, east: e,
      q: u.get("q") ?? "", state: u.get("state"),
      kind: DIRECTORY_KINDS.includes(kind as DirectoryKind) ? (kind as DirectoryKind) : null,
      group: group === "equine" || group === "non_equine" ? group : null,
      service: u.get("service"), discipline: u.get("discipline"), breed: u.get("breed"), type: u.get("type"), openOnly: u.get("open") === "1",
    });
    return NextResponse.json({ points, total: points.length ? Number(need(points[0], "points[0]").total) : 0 }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return NextResponse.json({ error: "The map didn't load. Check your signal and try again." }, { status: 502 });
  }
}
