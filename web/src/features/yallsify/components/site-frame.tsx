import type { ReactNode } from "react";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import type { DeskPage } from "@core/desk/pages";
import { EmptyState } from "@core/ui/empty-state";
import { mySite } from "../data/my-site";
import type { Site } from "../domain/site";

export type SiteParams = { params: Promise<{ slug: string }> };
type Key = "edit" | "news" | "messages" | "numbers";
const TABS: { key: Key; label: string }[] = [{ key: "edit", label: "Edit" }, { key: "news", label: "News" }, { key: "messages", label: "Messages" }, { key: "numbers", label: "Numbers" }];

/** Finds the website among my own pages' and draws one of its screens around it. */
export async function SiteFrame({ slug, tab, sub, children }: { slug: string; tab: Key; sub: string; children: (site: Site, page: DeskPage) => Promise<ReactNode> }) {
  const found = await mySite(slug), back = { href: "/sites", label: "Your website" };
  if (found.state !== "ok") {
    return (
      <DeskFrame title="Your website" back={back}>
        {found.state === "no-page" && <NoPageYet what="Ranch Sites" />}
        {found.state === "gone" && <EmptyState icon="globe" title="That website isn't here" body="It may have been deleted, or its address changed." action={{ label: "See your websites", href: "/sites" }} />}
        {found.state === "error" && <p role="alert" className="error-box">Your website didn&rsquo;t load. Reload the page to try again.</p>}
      </DeskFrame>
    );
  }
  const { site, page } = found;
  return (
    <DeskFrame title={site.title} sub={sub} back={{ ...back, href: `/sites?page=${page.id}` }} tabs={{ label: "Your website", current: tab, items: TABS.map((t) => ({ ...t, href: `/sites/${site.slug}/${t.key}` })) }}>
      {await children(site, page)}
    </DeskFrame>
  );
}
