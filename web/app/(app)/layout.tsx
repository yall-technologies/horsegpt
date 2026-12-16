import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { AppShell } from "@/components/shell/app-shell";
import type { ChatSummary } from "@/components/shell/chat-history";
import { OfflineMember } from "@/components/sw-register";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const sb = await supabaseServer();
  const { data } = await sb.rpc("chat_list");
  const chats = (data ?? []) as ChatSummary[];
  return (
    <AppShell me={{ firstName: me.firstName, lastName: me.lastName, memberNo: me.memberNo, isAdmin: me.isAdmin }} chats={chats}>
      <OfflineMember id={me.memberNo} />
      {children}
    </AppShell>
  );
}
