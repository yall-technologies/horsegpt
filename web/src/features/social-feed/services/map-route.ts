import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { mapSpots, myPlaces } from "../data/places";
import { moreSwitches } from "../data/more-switches";

const LAT = 90, LNG = 180;
const lat = z.coerce.number().min(-LAT).max(LAT), lng = z.coerce.number().min(-LNG).max(LNG);
const Box = z.object({ s: lat, w: lng, n: lat, e: lng });

/** GET /api/posts/map: public check-ins and shows inside a box, or with ?mine=1 everywhere I have been. */
export async function mapRoute(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams), box = Box.safeParse(q);
  if (!(await moreSwitches()).map) return NextResponse.json({ error: "The map is switched off right now." }, { status: 503 });
  if (q.mine !== "1" && !box.success) return NextResponse.json({ error: "Move the map and try again." }, { status: 400 });
  const r = q.mine === "1" || !box.success ? await myPlaces() : await mapSpots(box.data);
  return r.state === "ok" ? NextResponse.json({ spots: r.rows }, { headers: { "cache-control": "private, no-store" } }) : NextResponse.json({ error: "The map didn't load." }, { status: 502 });
}
