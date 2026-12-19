import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { EVENTS, ROLE_INFO } from "../config/setup-choices";
import type { Answers, RoleKey } from "../domain/setup-types";
import { SetupChat } from "./setup-chat";

export async function SetupChatPage({ searchParams }: { searchParams: Promise<{ events?: string }> }) {
  const { events = "" } = await searchParams;
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: acc } = await sb.from("accounts").select("first_name,last_name,city,residence_state,roles").eq("user_id", me.userId).maybeSingle();
  const roles = ((acc?.roles as string[] | null) ?? []).filter((r): r is RoleKey => ROLE_INFO.some((x) => x.key === r));
  if (roles.length === 0) redirect("/setup");
  // Never ask what we already know: events picked on the form fill the events question.
  const evs = events.split("|").filter((e) => EVENTS.includes(e));
  const initial: Answers = {};
  if (evs.length) {
    if (roles.includes("rider")) initial.R1 = evs;
    else if (roles.includes("trainer")) initial.T2 = evs;
    else if (roles.includes("fan")) initial.N1 = evs;
  }
  return <SetupChat firstName={acc?.first_name ?? me.firstName} lastName={acc?.last_name ?? me.lastName} town={acc?.city ?? null}
    state={acc?.residence_state ?? null} roles={roles} initial={initial} />;
}
