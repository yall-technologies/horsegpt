"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { CAP_REF } from "../config/caps";
import { isUuid } from "../domain/social-core";
import { resolveMemberRef } from "../people/handles";
import { acceptFriend, addToList, askFriend, dropList, endFriend, makeList, takeFromList } from "./friend-data";

// Server actions for W32 friends and lists.
export type FriendFormState = { error?: string; done?: boolean };
type Out = { ok: true } | { ok: false; error: string };
const id = (f: FormData, k: string) => { const v = String(f.get(k) ?? ""); return isUuid(v) ? v : null; };

async function run(work: () => Promise<Out>): Promise<FriendFormState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const r = await work();
  if (!r.ok) return { error: r.error };
  revalidatePath("/friends");
  revalidatePath("/lists", "layout");
  revalidatePath("/members", "layout");
  return { done: true };
}

export async function friendAction(_: FriendFormState, f: FormData): Promise<FriendFormState> {
  const what = String(f.get("do") ?? "");
  const user = id(f, "user"), row = id(f, "row");
  if (what === "ask" && user) return run(() => askFriend(user));
  if (what === "accept" && row) return run(() => acceptFriend(row));
  if (what === "end" && row) return run(() => endFriend(row));
  return { error: "Reload the page and try again." };
}
export async function listAction(_: FriendFormState, f: FormData): Promise<FriendFormState> {
  const what = String(f.get("do") ?? "");
  const list = id(f, "list");
  if (what === "make") {
    const name = String(f.get("name") ?? "").trim().slice(0, CAP_REF);
    return name ? run(() => makeList(name)) : { error: "Name the list." };
  }
  if (!list) return { error: "Reload the page and try again." };
  if (what === "drop") return run(() => dropList(list));
  if (what === "take") { const m = id(f, "member"); return m ? run(() => takeFromList(list, m)) : { error: "Reload the page." }; }
  const handle = String(f.get("person_handle") ?? "").trim().replace(/^@/, "");
  const member = handle ? await resolveMemberRef(handle) : null;
  if (!member) return { error: "Pick someone from the list." };
  return run(() => addToList(list, member));
}
