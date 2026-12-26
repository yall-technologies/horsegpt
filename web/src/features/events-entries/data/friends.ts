import "server-only";
import { readRows } from "./call";

export type Friend = { event_id: string; user_id: string; name: string; handle: string | null; how: string };

/** People the member follows who say they're going. The database leaves out under 18s, blocked people and anyone who keeps their name off. */
export async function friendsGoing(events: string[] | null = null): Promise<Map<string, Friend[]>> {
  const r = await readRows<Friend>("event_friends", { p_events: events });
  const out = new Map<string, Friend[]>();
  for (const f of r.rows) out.set(f.event_id, [...(out.get(f.event_id) ?? []), f]);
  return out;
}
export const namesBy = (m: Map<string, Friend[]>) => new Map([...m].map(([k, v]) => [k, v.map((f) => f.name)]));
