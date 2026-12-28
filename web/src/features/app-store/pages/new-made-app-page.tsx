import { redirect } from "next/navigation";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { MadeNew } from "../components/made-new";
import { loadStore } from "../services/load-store";

/** Make an app: start from a ready-made one, from your own words, or from nothing. */
export async function NewMadeAppPage() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const [{ makingOn }, aiOn] = await Promise.all([loadStore(me.userId), readLiveFlag("mini_app_ai")]);
  return (
    <div className="mx-auto grid w-full max-w-[720px] grid-cols-1 gap-5">
      <ButtonLink href="/apps/made" variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start">Made by members</ButtonLink>
      <PageHeader title="Make an app" sub="Put it together from ready-made parts. Only you see it until you share it." />
      {makingOn ? <MadeNew aiOn={aiOn} />
        : <EmptyState icon="appsGrid" title="Making apps is switched off right now" body="Everything you saved is safe. Try again later." action={{ label: "See all apps", href: "/apps" }} />}
    </div>
  );
}
