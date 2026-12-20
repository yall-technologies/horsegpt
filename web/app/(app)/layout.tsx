import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ADMIN_HOST } from "@core/hosts";
import { requestHost } from "@core/supabase/cookie-options";
import { getMe, supabaseServer } from "@core/supabase/server";
import { AppShell } from "@features/app-shell";
import type { ChatSummary } from "@features/chat-ai";
import { gateConfig, isTester } from "@features/accounts-signin";
import { appVersion } from "@features/admin-support";
import { isVetPro } from "@/lib/data/vet";
import { unreadCount } from "@/lib/data/unread";
import { OfflineMember } from "@features/app-shell";
import { myClosedAccount } from "@features/accounts-signin/server";
import { getMyPlanRow } from "@features/plans-billing/server";
import { accountPlanName } from "@features/plans-billing";
import { shortCached } from "@core/data/user-cache";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const host = requestHost((await headers()).get("host"));
  const me = await getMe();
  if (!me) redirect((await myClosedAccount()) ? "/reactivate" : host === ADMIN_HOST ? "/sign-in?next=/admin" : "/sign-in");
  // Admin host is Admin Studio only: skip the member HorseGPT shell (chat list, sidebar, account menu).
  if (host === ADMIN_HOST) return children;
  // Private test build: the proxy already sends non-testers away; this is the second lock.
  const gate = gateConfig(process.env);
  if (gate.on && !isTester(gate, me)) redirect("/invite-only");
  const feedback = gate.on || process.env.FEEDBACK_BUTTON === "1" ? appVersion(process.env) : null;
  const sb = await supabaseServer();
  // All side-menu reads at once (they used to wait on each other). The badge, unread count and plan label are
  // kept a few seconds per member (lib/user-cache.ts): they ran on every page and were most of the database load.
  const [{ data }, pro, unread, plan] = await Promise.all([sb.rpc("chat_list"),
    shortCached(`pro:${me.userId}`, 60_000, () => isVetPro()).catch(() => false),
    shortCached(`unread:${me.userId}`, 15_000, () => unreadCount()).catch(() => 0),
    shortCached(`plan:${me.userId}`, 30_000, () => getMyPlanRow()).catch(() => null)]);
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
