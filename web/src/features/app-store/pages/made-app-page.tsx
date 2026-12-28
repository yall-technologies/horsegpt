import { notFound, redirect } from "next/navigation";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { Badge, ButtonLink, ErrorState } from "@core/ui";
import { AppChoices } from "../components/app-choices";
import { AppIcon } from "../components/app-icon";
import { AppReviews } from "../components/app-reviews";
import { CopyAppButton } from "../components/copy-app-button";
import { ExportLinks } from "../components/export-links";
import { MadeOpened } from "../components/made-opened";
import { MadeOwner } from "../components/made-owner";
import { MadeRun } from "../components/made-run";
import { ReportAppForm } from "../components/report-form";
import { MADE_PAGE } from "../config/store-cache";
import { iconNamed } from "../config/looks";
import { isMadeId } from "../domain/made-id";
import { makerName } from "../domain/made-words";
import { MADE_PREFIX } from "../domain/resolve-apps";
import { loadStore } from "../services/load-store";
import { myEntries } from "../services/my-entries";
import { openMadeApp } from "../services/open-made-app";
import { myMadeHorses } from "../services/made-horses";

/** A member-made app, open and running, with the maker's controls when it is theirs. */
export async function MadeAppPage({ id }: { id: string }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!isMadeId(id)) notFound();
  const app = await openMadeApp(id);
  if (!app) notFound();
  const asksHorse = app.blocks.some((b) => b.type === "field" && b.kind === "horse");
  const [store, entries, horses, checked] = await Promise.all([loadStore(me.userId), myEntries(id), asksHorse ? myMadeHorses() : [], readLiveFlag("mini_app_review")]);
  const key = `${MADE_PREFIX}${id}`;
  return (
    <article className="mx-auto grid w-full max-w-[720px] grid-cols-1 gap-6">
      <MadeOpened app={key} />
      <ButtonLink href="/apps/made" variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start">Made by members</ButtonLink>
      <header className="flex items-start gap-4">
        <AppIcon icon={iconNamed(app.icon)} tone={app.tone} size="big" />
        <div className="long-text min-w-0">
          <h1>{app.name}</h1>
          <p className="text-muted">{app.tagline}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5"><Badge>{app.category}</Badge>{!app.mine && <span className="text-[14px] text-muted"><span>Made by</span> <span>{makerName(app.maker)}</span></span>}</p>
        </div>
      </header>
      {app.mine && <MadeOwner app={app} checked={checked} />}
      <p className="long-text whitespace-pre-wrap">{app.description}</p>
      {entries.state !== "ok" ? <ErrorState title="What you saved didn&rsquo;t load" body="Reload the page to try again." />
        : <MadeRun app={id} blocks={app.blocks} entries={entries.rows} horses={horses} />}
      {entries.rows.length >= MADE_PAGE && <p className="text-muted">Your newest entries show here, and totals count only these. Download to get all of them.</p>}
      {entries.rows.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1"><ExportLinks id={id} /></div>}
      <AppChoices appKey={key} name={app.name} canHide={false} />
      {store.makingOn && (app.mine || app.can_copy) && <CopyAppButton id={id} />}
      {store.reviewsOn && app.live_version !== null && <AppReviews app={key} canWrite={!app.mine} />}
      {!app.mine && <ReportAppForm kind="mini_app" id={id} label="Report this app" />}
    </article>
  );
}
