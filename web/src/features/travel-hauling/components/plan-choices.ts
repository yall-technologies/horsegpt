import "server-only";
import { callName, listHorses } from "@/lib/data/care";
import { listTrailers } from "@/lib/data/travel";
import { rigs } from "../data/rigs";

/** The horses, trailers and trucks the trip form offers. */
export async function planChoices() {
  const [horses, trailers, all] = await Promise.all([listHorses(), listTrailers(), rigs()]);
  return { horses: horses.rows.map((h) => ({ id: h.id, name: callName(h) })), trailers: trailers.rows, trucks: all.rows.filter((r) => r.kind === "truck") };
}
