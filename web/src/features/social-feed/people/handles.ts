import { CAP_HANDLES } from "../config/caps";
import "server-only";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isHandle, isOldMemberNumber } from "../domain/member-handle";

// Public member addresses. A member page lives at /members/<handle>, a random 12-character code, never the member number.
// The database only hands out a handle for members the signed-in person may already see a card for
// (under-18s and test accounts stay hidden), so a missing entry means "no link".
export async function memberHandles(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))].slice(0, CAP_HANDLES);
  const out = new Map<string, string>();
  if (!list.length) return out;
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("member_handles", { p_users: list });
    for (const r of (data ?? []) as { user_id: string; handle: string }[]) out.set(r.user_id, r.handle);
  } catch {
    // no handle, no link
  }
  return out;
}

export async function memberHandle(id: string | null | undefined): Promise<string | null> {
  return (await memberHandles([id])).get(id ?? "") ?? null;
}

// /members/<ref>: a handle gives the member's id. The old numeric address (/members/12) is a 404 for everyone except
// the member themselves and admins, who are sent on to the handle address. Returns null for "not found".
export async function resolveMemberRef(ref: string, sub = ""): Promise<string | null> {
  if (isHandle(ref)) {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("member_by_handle", { p_handle: ref });
    return (data as string | null) ?? null;
  }
  if (isOldMemberNumber(ref)) {
    const me = await getMe();
    if (!me) return null;
    if (me.memberNo === Number(ref)) redirect(`/members/${me.handle}${sub}`);
    if (me.isAdmin) {
      const sb = await supabaseServer();
      const { data } = await sb.from("accounts").select("public_handle").eq("member_no", Number(ref)).maybeSingle();
      if (data?.public_handle) redirect(`/members/${data.public_handle}${sub}`);
    }
  }
  return null;
}
