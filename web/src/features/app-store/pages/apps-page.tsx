import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, PageHeader } from "@core/ui";
import { AppBrowser } from "../components/app-browser";
import { PinOrder } from "../components/pin-order";
import { loadStore } from "../services/load-store";

export async function AppsPage() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const { makingOn } = await loadStore(me.userId);
  return (
    <div className="grid grid-cols-1 gap-5">
      <PageHeader title="Apps" sub="Tap an app to open it. Tap its star to pin it to the top."
        action={makingOn ? <ButtonLink href="/apps/made" size="sm">Made by members</ButtonLink> : undefined} />
      <div className="justify-self-stretch"><PinOrder /></div>
      <AppBrowser showRecent />
    </div>
  );
}
