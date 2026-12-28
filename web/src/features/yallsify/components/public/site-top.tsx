import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { topClass } from "../../domain/looks";
import { callHref } from "../../domain/phone";
import type { PublicSite } from "../../domain/public-site";

export const SiteTop = ({ site }: { site: PublicSite }) => (
  <header className={cx("grid gap-3 rounded-[16px] border p-5", topClass(site.look))}>
    <h1 className="text-inherit long-text">{site.title}</h1>
    {site.tagline && <p className="text-[18px] long-text">{site.tagline}</p>}
    {(site.phone || site.email) && (
      <p className="flex flex-wrap gap-2">
        {site.phone && <a href={callHref(site.phone)} className={buttonClass("secondary", "md")}>Call {site.phone}</a>}
        {site.email && <a href={`mailto:${encodeURI(site.email)}`} className={buttonClass("secondary", "md")}>Email us</a>}
      </p>
    )}
  </header>
);
