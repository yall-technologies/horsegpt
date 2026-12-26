import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { pathIsOff } from "@core/switches/app-paths";
import { appState } from "@features/admin-support/server";
import { Badge, ButtonLink } from "@core/ui";
import { AppChoices } from "../components/app-choices";
import { AppIcon } from "../components/app-icon";
import { AppReviews } from "../components/app-reviews";
import { isMadeId } from "../domain/made-id";
import { permissionWords } from "../domain/permission-words";
import { madeHref, MADE_PREFIX } from "../domain/resolve-apps";
import { loadStore } from "../services/load-store";

type Screen = { href: string; label: string };

/** One app: what it does, open it, pin it, its screens, what it may ask for, and what members say. */
export async function AppPage({ appKey, screens }: { appKey: string; screens: Screen[] }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (appKey.startsWith(MADE_PREFIX) && isMadeId(appKey.slice(MADE_PREFIX.length))) redirect(madeHref(appKey.slice(MADE_PREFIX.length)));
  const [store, state] = await Promise.all([loadStore(me.userId), appState()]);
  const app = store.apps.find((a) => a.key === appKey);
  if (!app || !app.inStore) notFound();
  const real = app.sameAs ? store.apps.find((a) => a.key === app.sameAs) : undefined;
  const on = app.isOn && (app.alwaysOn || !pathIsOff(app.href, state.off));
  const asks = permissionWords(app.permissions);
  return (
    <article className="mx-auto grid w-full max-w-[720px] grid-cols-1 gap-6">
      <ButtonLink href="/apps" variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start">All apps</ButtonLink>
      <header className="flex items-start gap-4">
        <AppIcon icon={app.icon} tone={app.tone} size="big" />
        <div className="long-text min-w-0">
          <h1>{app.name}</h1>
          <p className="text-muted">{app.tagline}</p>
          <p className="mt-1.5 flex flex-wrap gap-1.5"><Badge>{app.category}</Badge><Badge><span>Ages</span> <span>{app.ageRating}</span></Badge></p>
        </div>
      </header>
      {on ? <ButtonLink href={app.href} variant="primary" className="justify-self-start">Open</ButtonLink> : <p role="status" className="notice">This app is turned off right now. Everything you saved is safe.</p>}
      {real && <p className="notice"><span>This opens the same screens as</span> <Link href={`/apps/${real.key}`} className="font-semibold underline">{real.name}</Link></p>}
      <p className="long-text">{app.description}</p>
      {on && !real && <AppChoices appKey={app.key} name={app.name} canHide={!app.alwaysOn} />}
      {on && screens.length > 1 && (
        <section aria-labelledby="screens-h" className="grid gap-2">
          <h2 id="screens-h">Screens in this app</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {screens.filter((s) => !pathIsOff(s.href, state.off)).map((s) => <li key={s.href}><Link href={s.href} className="flex min-h-12 items-center rounded-[14px] border border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-soft hover:text-ink">{s.label}</Link></li>)}
          </ul>
        </section>
      )}
      <section aria-labelledby="asks-h" className="grid gap-2">
        <h2 id="asks-h">What it may ask for</h2>
        {asks.length ? <ul className="list-disc pl-5">{asks.map((a) => <li key={a}>{a}</li>)}</ul> : <p className="text-muted">Nothing from your phone.</p>}
      </section>
      {store.reviewsOn && !real && <AppReviews app={app.key} canWrite={on} />}
    </article>
  );
}
