"use server";
import type { Point } from "../data/places";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";
import { measure } from "../domain/walked";

const CORNERS = 3;
const MOST = 2000;
const LAT = 90;
const LNG = 180;
const fair = (p: Point) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= LAT && Math.abs(p.lng) <= LNG;

/** Keeps the line somebody walked around an area, with the acres and fence it measures. */
export async function saveOutline(area: string, points: Point[]): Promise<Told> {
  if (!isId(area) || !Array.isArray(points) || points.length < CORNERS || points.length > MOST || !points.every(fair)) return { ok: false, message: "Mark at least 3 corners first." };
  const line = points.map(({ lat, lng }) => ({ lat, lng }));
  const { acres, fenceFeet } = measure(line);
  const r = await send("barn_places", (sb) => sb.from("barn_places").update({ outline: line, acres, fence_feet: fenceFeet }).eq("id", area).select("id").single());
  return told(r, `Saved: ${acres} acres and ${fenceFeet.toLocaleString("en-US")} feet of fence.`);
}
