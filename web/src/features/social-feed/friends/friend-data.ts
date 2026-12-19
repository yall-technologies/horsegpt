import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { fail, type Done } from "../feed/social-data";
import { memberHandles } from "../people/handles";

// Corral W32 (S17): friends (request, accept, end), Inner Circle, Favorites and custom lists.
export type FriendState = "none" | "sent" | "received" | "friends";
export type FriendRow = { id: string; other: string; name: string; handle: string | null; status: "pending" | "accepted"; incoming: boolean; since: string };
export type MemberList = { id: string; kind: "inner_circle" | "favorites" | "custom"; name: string; count: number };
export type ListPerson = { member: string; name: string; handle: string | null };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

const say = (m: string) => (/HG_OFF/.test(m) ? "Friend requests are switched off right now." : /duplicate key/.test(m) ? "That is already there." : /foreign key/.test(m) ? "Posts are shared with this list. Take people off it instead." : "");
async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    if (!error) return { ok: true, data: null };
    const s = say(error.message ?? "");
    return s ? { ok: false, error: s } : fail(error);
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}
async function names(ids: string[]): Promise<Map<string, string>> {
  const sb = await supabaseServer();
  const uniq = [...new Set(ids)];
  const cards = await Promise.all(uniq.map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u }))));
  return new Map(cards.flatMap((c) => c.rows.map((x) => [x.user_id, x.display_name] as const)));
}

export async function myFriendships(me: string): Promise<Loaded<FriendRow>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; requester: string; addressee: string; status: "pending" | "accepted"; created_at: string; accepted_at: string | null }>(
    sb.from("friendships").select("id, requester, addressee, status, created_at, accepted_at").order("created_at", { ascending: false }));
  const others = r.rows.map((f) => (f.requester === me ? f.addressee : f.requester));
  const [n, h] = await Promise.all([names(others), memberHandles(others)]);
  return { ...r, rows: r.rows.map((f, i) => {
    const other = others[i] ?? "";
    return { id: f.id, other, name: n.get(other) ?? "Member", handle: h.get(other) ?? null, status: f.status, incoming: f.addressee === me, since: f.accepted_at ?? f.created_at };
  }) };
}
export async function friendState(me: string, other: string): Promise<{ state: FriendState; id: string | null }> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; requester: string; status: string }>(sb.from("friendships").select("id, requester, status")
    .or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`).limit(1));
  const f = r.rows[0];
  if (!f) return { state: "none", id: null };
  return { state: f.status === "accepted" ? "friends" : f.requester === me ? "sent" : "received", id: f.id };
}
export const askFriend = (other: string) => run((sb) => sb.from("friendships").insert({ addressee: other }));
export const acceptFriend = (id: string) => run((sb) => sb.from("friendships").update({ status: "accepted" }).eq("id", id));
export const endFriend = (id: string) => run((sb) => sb.from("friendships").delete().eq("id", id));

const SPECIAL = [{ kind: "inner_circle", name: "Inner Circle" }, { kind: "favorites", name: "Favorites" }] as const;
export async function myLists(): Promise<Loaded<MemberList>> {
  const sb = await supabaseServer();
  const read = () => loadRows<{ id: string; kind: MemberList["kind"]; name: string; list_members: { count: number }[] }>(
    sb.from("member_lists").select("id, kind, name, list_members(count)").order("created_at"));
  let r = await read();
  const missing = SPECIAL.filter((s) => !r.rows.some((l) => l.kind === s.kind));
  if (r.state === "ok" && missing.length) {
    await sb.from("member_lists").insert(missing.map((s) => ({ kind: s.kind, name: s.name })));
    r = await read();
  }
  return { ...r, rows: r.rows.map((l) => ({ id: l.id, kind: l.kind, name: l.name, count: l.list_members[0]?.count ?? 0 })) };
}
export async function listPeople(listId: string): Promise<Loaded<ListPerson>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ member: string }>(sb.from("list_members").select("member").eq("list_id", listId).order("added_at"));
  const ids = r.rows.map((x) => x.member);
  const [n, h] = await Promise.all([names(ids), memberHandles(ids)]);
  return { ...r, rows: ids.map((m) => ({ member: m, name: n.get(m) ?? "Member", handle: h.get(m) ?? null })) };
}
export const makeList = (name: string) => run((sb) => sb.from("member_lists").insert({ name }));
export const dropList = (id: string) => run((sb) => sb.from("member_lists").delete().eq("id", id).eq("kind", "custom"));
export const addToList = (list: string, member: string) => run((sb) => sb.from("list_members").insert({ list_id: list, member }));
export const takeFromList = (list: string, member: string) => run((sb) => sb.from("list_members").delete().eq("list_id", list).eq("member", member));
