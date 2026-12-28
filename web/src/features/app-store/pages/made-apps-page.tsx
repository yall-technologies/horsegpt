import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { MadeLine } from "../components/made-line";
import { MadeSearch } from "../components/made-search";
import { MyMadeData } from "../components/my-made-data";
import { MADE_PAGE } from "../config/store-cache";
import { loadStore } from "../services/load-store";
import { listMadeApps } from "../services/list-made-apps";
import { myMadeData } from "../services/my-made-data";

const LIST = "grid grid-cols-1 gap-2 sm:grid-cols-2";

/** Apps members made: the ones they shared, this member's own, and everything this member saved in them. */
export async function MadeAppsPage({ words }: { words: string }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const [{ makingOn }, shared, mine, saved] = await Promise.all([loadStore(me.userId), listMadeApps("all", words), listMadeApps("mine"), myMadeData()]);
  const others = shared.rows.filter((a) => !a.mine);
  return (
    <div className="grid grid-cols-1 gap-6">
      <ButtonLink href="/apps" variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start">All apps</ButtonLink>
      <PageHeader title="Made by members" sub="Small apps horse people put together. Use one, or make your own."
        action={makingOn ? <ButtonLink href="/apps/made/new" variant="primary" icon="plus">Make an app</ButtonLink> : undefined} />
      {!makingOn && <p role="status" className="notice">Member-made apps are switched off right now. Everything you saved is safe.</p>}
      {mine.state !== "ok" ? <ErrorState title="Your apps didn&rsquo;t load" body="Reload the page to try again." /> : mine.rows.length > 0 && (
        <section aria-labelledby="mine-h" className="grid gap-3">
          <h2 id="mine-h">Your apps</h2>
          <ul className={LIST}>{mine.rows.map((a) => <MadeLine key={a.id} app={a} />)}</ul>
        </section>
      )}
      {makingOn && (
        <section aria-labelledby="shared-h" className="grid gap-3">
          <h2 id="shared-h">Shared by members</h2>
          <MadeSearch words={words} />
          {shared.state !== "ok" ? <ErrorState title="The shared apps didn&rsquo;t load" body="Reload the page to try again." />
            : others.length > 0 ? <ul className={LIST}>{others.map((a) => <MadeLine key={a.id} app={a} />)}</ul>
              : words ? <p role="status" className="py-6 text-center text-muted">No app matches that. Try another word.</p>
                : <EmptyState icon="appsGrid" title="Nobody else has shared an app yet" body="Make one and share it. It shows up here for everyone." />}
          {shared.rows.length >= MADE_PAGE && <p className="text-muted">There are more. Search to find them.</p>}
        </section>
      )}
      {saved.state !== "ok" ? <ErrorState title="What you saved didn&rsquo;t load" body="Reload the page to try again." /> : <MyMadeData rows={saved.rows} />}
    </div>
  );
}
