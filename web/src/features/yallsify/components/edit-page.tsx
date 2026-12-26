import { Fold, Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { liveNumbers } from "@core/policy/live";
import { dropSite } from "../actions/drop-site";
import { pageIsPrivate } from "../data/page-private";
import { sitesOpen } from "../data/switches";
import { PublishPart } from "./publish-part";
import { SiteCode } from "./site-code";
import { SiteForm } from "./site-form";
import { SiteFrame, type SiteParams } from "./site-frame";

export async function SiteEditPage({ params }: SiteParams) {
  const { slug } = await params;
  return (
    <SiteFrame slug={slug} tab="edit" sub="What visitors see. Save, then open it.">
      {async (site, page) => {
        const [on, hiddenPage, { site_blocks_max }] = await Promise.all([sitesOpen(), pageIsPrivate(page.id), liveNumbers(["site_blocks_max"])]);
        return (
          <>
            <PublishPart site={site} page={page} on={on} hiddenPage={hiddenPage} />
            <Part id="words" title="What it says"><SiteForm key={site.id} site={site} max={site_blocks_max} /></Part>
            {on && site.published && !site.hidden_at && !hiddenPage && <Part id="code" title="Code to scan"><SiteCode slug={site.slug} name={site.title} /></Part>}
            {site.published ? <p className="text-muted">To delete this website, take it down first.</p> : (
              <Fold title="Delete this website">
                <p className="pb-3 text-muted">Its words, news, messages and visit counts are deleted for good.</p>
                <DeskForm action={dropSite} submit="Delete it for good" variant="danger" small hidden={{ site: site.id, page: page.id }} />
              </Fold>
            )}
          </>
        );
      }}
    </SiteFrame>
  );
}
