import { Fold, Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { liveNumbers } from "@core/policy/live";
import { dropSite } from "../actions/drop-site";
import { pageIsPrivate } from "../data/page-private";
import { domainsOpen, importOpen, sitesOpen } from "../data/switches";
import { ImportBox } from "./import-box";
import { OwnAddressPart } from "./own-address-part";
import { PublishPart } from "./publish-part";
import { SiteCode } from "./site-code";
import { SiteForm } from "./site-form";
import { SiteFrame, type SiteParams } from "./site-frame";

export async function SiteEditPage({ params, searchParams }: SiteParams & { searchParams: Promise<{ brought?: string }> }) {
  const [{ slug }, { brought }] = await Promise.all([params, searchParams]);
  return (
    <SiteFrame slug={slug} tab="edit" sub="What visitors see. Save, then open it.">
      {async (site, page) => {
        const [on, hiddenPage, { site_blocks_max }, canImport, ownAddresses] = await Promise.all([sitesOpen(), pageIsPrivate(page.id), liveNumbers(["site_blocks_max"]), importOpen(), domainsOpen()]);
        return (
          <>
            <PublishPart site={site} page={page} on={on} hiddenPage={hiddenPage} />
            {canImport && (
              <Fold title="Bring in my old website">
                <ImportBox key={brought} site={site.id} slug={site.slug} />
              </Fold>
            )}
            <Part id="words" title="What it says">
              {brought && <p role="status" className="notice">The words from your old page are at the end of your parts. Read them over, then save any changes.</p>}
              <SiteForm key={`${site.id}-${brought ?? ""}`} site={site} max={site_blocks_max} />
            </Part>
            {ownAddresses && <OwnAddressPart site={site} />}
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
