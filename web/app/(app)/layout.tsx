import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { AppShell } from "@/components/shell/app-shell";
import type { ChatSummary } from "@/components/shell/chat-history";
import { gateConfig, isTester } from "@/lib/auth/tester-gate";
import { appVersion } from "@/lib/feedback-core";
import { isVetPro } from "@/lib/data/vet";
import { unreadCount } from "@/lib/data/unread";
import { OfflineMember } from "@/components/sw-register";
import { myClosedAccount } from "@/lib/data/parent";
import { getMyPlanRow } from "@/lib/data/plans";
import { accountPlanName } from "@/lib/plans/catalog";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect((await myClosedAccount()) ? "/reactivate" : "/sign-in");
  // Private test build: the proxy already sends non-testers away; this is the second lock.
  const gate = gateConfig(process.env);
  if (gate.on && !isTester(gate, me)) redirect("/invite-only");
  const feedback = gate.on || process.env.FEEDBACK_BUTTON === "1" ? appVersion(process.env) : null;
  const sb = await supabaseServer();
  // All side-menu reads at once (they used to wait on each other).
  const [{ data }, pro, unread, plan] = await Promise.all([sb.rpc("chat_list"), isVetPro().catch(() => false), unreadCount().catch(() => 0), getMyPlanRow().catch(() => null)]);
  const chats = (data ?? []) as ChatSummary[];
  // The account menu shows the member's plan from the one plan record (my_plan(); the Plans page and the
  // chat question limit read the same). Null means Free.
  const planName = accountPlanName(plan?.plan_slug, plan?.plan_name);
  return (
    <AppShell me={{ firstName: me.firstName, lastName: me.lastName, handle: me.handle, isAdmin: me.isAdmin, isPro: me.isAdmin || pro, unread, planName }} chats={chats} feedback={feedback} phoneBanner={process.env.PHONE_SIGNIN === "1" && !me.phone}>
      <OfflineMember id={me.memberNo} />
      {children}
    </AppShell>
  );
}
