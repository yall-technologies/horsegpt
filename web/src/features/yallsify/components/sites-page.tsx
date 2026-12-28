import { Fold, NumberRow } from "@core/desk/bits";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import { Listing } from "@core/desk/listing";
import { deskPage } from "@core/desk/pages";
import { pageIsPrivate } from "../data/page-private";
import { pageSites, siteBoard } from "../data/sites";
import { sitesOpen } from "../data/switches";
import { SiteCard } from "./site-card";
import { StartForm } from "./start-form";

/** My websites for one page: what is open, how many came, and who wrote. */
export async function SitesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [{ page, pages }, on] = await Promise.all([searchParams.then((q) => deskPage(q.page)), sitesOpen()]);
  if (!page) return <DeskFrame title="Your website" back={{ href: "/business", label: "Business" }}><NoPageYet what="Ranch Sites" /></DeskFrame>;
  const [sites, board, hiddenPage] = await Promise.all([pageSites(page.id), siteBoard(page.id), pageIsPrivate(page.id)]);
  const isOpen = (s: (typeof sites.rows)[number]) => s.published && !s.hidden_at && on && !hiddenPage;
  return (
    <DeskFrame title="Your website" sub="A public page for people who don't have an account." back={{ href: "/business", label: "Business" }} which={{ page, pages, path: "/sites" }}>
      {!on && <p className="notice">This part is switched off right now. What you saved is kept.</p>}
      {hiddenPage && sites.rows.length > 0 && <p className="notice">Your page is private, so visitors can&rsquo;t open its websites.</p>}
      {board && sites.rows.length > 0 && <NumberRow items={[
        { label: "Websites open", value: sites.rows.filter(isOpen).length },
        { label: `Visits, last ${board.days} days`, value: board.visits },
        { label: "New messages", value: board.leads, href: `/sites/mine/messages?page=${page.id}` },
      ]} />}
      <Listing state={sites.state} count={sites.rows.length} what="Your websites" icon="globe" empty="No website yet" hint="Start one below. You pick its name and address, fill it in, then open it.">
        <ul className="grid gap-3">{sites.rows.map((s) => <li key={s.id}><SiteCard site={s} open={isOpen(s)} /></li>)}</ul>
      </Listing>
      <Fold title="Start my website" open={sites.state === "ok" && sites.rows.length === 0}><StartForm page={page.id} name={page.name} /></Fold>
    </DeskFrame>
  );
}
