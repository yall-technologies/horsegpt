import { Part } from "@core/desk/bits";
import { EmptyState } from "@core/ui/empty-state";
import { siteBoard } from "../data/sites";
import { siteVisits } from "../data/visits";
import { CAME_FROM } from "../domain/came-from";
import { byDay, totalFrom } from "../domain/visits";
import { Bar } from "./bar";
import { DayTable } from "./day-table";
import { SiteFrame, type SiteParams } from "./site-frame";

export async function SiteNumbersPage({ params }: SiteParams) {
  const { slug } = await params;
  return (
    <SiteFrame slug={slug} tab="numbers" sub="How often it was opened, and how people got there. Nothing about visitors is kept.">
      {async (site, page) => {
        const board = await siteBoard(page.id), visits = board ? await siteVisits(site.id, board.days) : null;
        if (!board || visits?.state !== "ok") return <p role="alert" className="error-box">Your numbers didn&rsquo;t load. Reload the page to try again.</p>;
        const days = byDay(visits.rows), all = days.reduce((n, d) => n + d.total, 0);
        if (all === 0) return <EmptyState icon="gauge" title="No visits yet" body="Open your website, then share its address or put its code on a sign. Visits show here." action={{ label: "Get the address and code", href: `/sites/${site.slug}/edit` }} />;
        return (
          <>
            <Part id="from" title={`${all.toLocaleString("en-US")} ${all === 1 ? "visit" : "visits"}, last ${board.days} days`}>
              <ul className="grid gap-3">{CAME_FROM.map((c) => <li key={c.code}><Bar label={c.name} count={totalFrom(visits.rows, c.code)} of={all} /></li>)}</ul>
            </Part>
            <Part id="days" title="Day by day"><DayTable days={days} /></Part>
          </>
        );
      }}
    </SiteFrame>
  );
}
