import "server-only";
import { readRows, save } from "./call";

export type HaulRequest = {
  id: string; post_id: string; i_haul: boolean; i_sent: boolean; other_id: string; other_name: string; horses: number; horse_rows: { name: string; feed: string | null; care: string | null }[]; pickup_place: string | null;
  dropoff_place: string | null; message: string | null; quote_cents: number | null; quote_note: string | null; status: "asked" | "quoted" | "accepted" | "declined" | "cancelled" | "done"; trip_id: string | null; i_done: boolean; they_done: boolean;
  reviewed: boolean; can_review: boolean; from_city: string | null; from_state: string; to_city: string | null; to_state: string; leave_on: string; created_at: string;
};
export type AskHorse = { animal_id: string | null; name: string; feed: string | null; care: string | null };
export const myHaulRequests = () => readRows<HaulRequest>("myHaulRequests", (sb) => sb.rpc("haul_requests_mine"));
export const sendHaulRequest = (post: string, r: { horses: AskHorse[]; count: number | null; pickup: string | null; dropoff: string | null; message: string | null; quoteCents: number | null }) =>
  save("sendHaulRequest", (sb) => sb.rpc("haul_request_send", { p_post: post, p_horses: r.horses, p_count: r.count, p_pickup: r.pickup, p_dropoff: r.dropoff, p_message: r.message, p_quote_cents: r.quoteCents }));
export const quoteHaul = (id: string, cents: number, note: string | null) => save("quoteHaul", (sb) => sb.rpc("haul_request_quote", { p_id: id, p_cents: cents, p_note: note }));
export const answerHaul = (id: string, what: "accept" | "decline" | "cancel" | "done") => save("answerHaul", (sb) => sb.rpc("haul_request_answer", { p_id: id, p_what: what }));
export const putHaulOnTrip = (id: string, trip: string) => save("putHaulOnTrip", (sb) => sb.rpc("haul_request_to_trip", { p_id: id, p_trip: trip }));

export async function spacesLeft(posts: string[]): Promise<Map<string, number>> {
  if (!posts.length) return new Map();
  const r = await readRows<{ post_id: string; spaces_left: number }>("spacesLeft", (sb) => sb.rpc("haul_spaces_left", { p_posts: posts }));
  return new Map(r.rows.map((x) => [x.post_id, x.spaces_left]));
}

export type HaulExtras = { price_cents: number | null; price_kind: string | null; trailer_type: string | null };
/** Price and trailer type, the parts this app added to a hauling post. */
export async function haulExtras(posts: string[]): Promise<Map<string, HaulExtras>> {
  if (!posts.length) return new Map();
  const r = await readRows<HaulExtras & { id: string }>("haulExtras", (sb) => sb.from("haul_posts").select("id,price_cents,price_kind,trailer_type").in("id", posts));
  return new Map(r.rows.map((x) => [x.id, x]));
}
export const editHaulPost = (id: string, change: Record<string, unknown>) => save("editHaulPost", (sb, me) => sb.from("haul_posts").update(change).eq("id", id).eq("created_by", me).select("id"));
