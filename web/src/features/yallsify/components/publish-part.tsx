import Link from "next/link";
import { Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import type { DeskPage } from "@core/desk/pages";
import { ButtonLink } from "@core/ui/button";
import { publishSite } from "../actions/publish-site";
import { sitePath, type Site } from "../domain/site";

/** Whether visitors can see it, and the button that changes that. */
export function PublishPart({ site, page, on, hiddenPage }: { site: Site; page: DeskPage; on: boolean; hiddenPage: boolean }) {
  const seen = site.published && on && !site.hidden_at && !hiddenPage;
  return (
    <Part id="open" title={seen ? "Open to everybody" : "Not open to visitors"}>
      <p className="long-text">Address: {sitePath(site.slug)}</p>
      {!on && <p className="notice">This part is switched off right now. What you saved is kept.</p>}
      {site.hidden_at && <p className="notice">HorseGPT has hidden this website, so visitors can&rsquo;t open it.</p>}
      {hiddenPage && <p className="notice">Your page is private, so visitors can&rsquo;t open this website. <Link href={`/profiles/${page.slug}/edit`}>Change who can see your page</Link>.</p>}
      {seen && <ButtonLink href={sitePath(site.slug)} icon="eye" className="justify-self-start">See it</ButtonLink>}
      {(site.published || on) && <DeskForm action={publishSite} submit={site.published ? "Take it down" : "Open my website"} variant={site.published ? "secondary" : "primary"} hidden={{ site: site.id, on: site.published ? "0" : "1" }} />}
    </Part>
  );
}
