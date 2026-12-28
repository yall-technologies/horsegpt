import { getTz } from "@core/config/tz";
import { Fold } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { siteNews } from "../data/news";
import { NewsCard } from "./news-card";
import { NewsForm } from "./news-form";
import { SiteFrame, type SiteParams } from "./site-frame";

export async function SiteNewsPage({ params }: SiteParams) {
  const { slug } = await params;
  return (
    <SiteFrame slug={slug} tab="news" sub="Short posts for your website. The newest shows first.">
      {async (site) => {
        const [news, tz] = await Promise.all([siteNews(site.id), getTz()]);
        return (
          <>
            {!site.shows.includes("news") && <p className="notice">News is turned off for this website. Turn it on under Edit to show these.</p>}
            <Fold title="New post" open={news.state === "ok" && news.rows.length === 0}><NewsForm site={site.id} /></Fold>
            <Listing state={news.state} count={news.rows.length} what="Your news" icon="doc" empty="No news yet" hint="Write the first one above: new arrivals, open stalls, lesson times.">
              <ul className="grid gap-3">{news.rows.map((n) => <li key={n.id}><NewsCard site={site.id} news={n} tz={tz} /></li>)}</ul>
            </Listing>
          </>
        );
      }}
    </SiteFrame>
  );
}
