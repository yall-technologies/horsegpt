import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { MadeBuilder } from "../components/made-builder";
import { partsFrom } from "../domain/made-draft-model";
import { isMadeId } from "../domain/made-id";
import { madeHref } from "../domain/resolve-apps";
import { loadStore } from "../services/load-store";
import { openMadeApp } from "../services/open-made-app";

/** The maker changes their own app. What members use stays as it was until the change is shared. */
export async function EditMadeAppPage({ id }: { id: string }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!isMadeId(id)) notFound();
  const [app, { makingOn }] = await Promise.all([openMadeApp(id, true), loadStore(me.userId)]);
  if (!app?.mine) notFound();
  const waiting = app.open_version?.state === "in_review";
  const { name, tagline, description, category, icon, tone, can_copy } = app;
  return (
    <div className="mx-auto grid w-full max-w-[720px] grid-cols-1 gap-5">
      <ButtonLink href={madeHref(id)} variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start">Back to the app</ButtonLink>
      <PageHeader title="Change your app" sub={app.live_version ? "Members keep using the version they have until you share the change." : "Only you see it until you share it."} />
      {!makingOn ? <EmptyState icon="appsGrid" title="Making apps is switched off right now" body="Everything you saved is safe. Try again later." />
        : waiting ? <EmptyState icon="clock" title="This version is being checked" body="Take it back from checking first, then change it." action={{ label: "Back to the app", href: madeHref(id) }} />
          : <MadeBuilder id={id} head={{ name, tagline, description, category, icon, tone, can_copy }} parts={partsFrom(app.blocks)} shared={app.live_version !== null} whatChanged={app.open_version ? app.what_changed ?? "" : ""} />}
    </div>
  );
}
