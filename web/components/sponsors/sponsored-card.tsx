import { Badge, Icon } from "@/components/ui";
import { hostOf } from "@/lib/news-core";
import type { Sponsor } from "@/lib/data/services";

// A clearly labelled "Sponsored" card. No ad network and no tracking: a plain link to the sponsor's own site.
// Callers only pass sponsors the database let this member see (never anyone under 13).
export function SponsoredCard({ sponsor }: { sponsor: Sponsor }) {
  return (
    <aside aria-label={`Sponsored: ${sponsor.name}`} className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4 md:p-5">
      <p className="flex items-center gap-2 text-[14px]"><Badge tone="sample">Sponsored</Badge><span className="text-muted">Paid for by {sponsor.name}</span></p>
      <h2 className="text-[18px]">{sponsor.name}</h2>
      {sponsor.blurb && <p className="text-[15.5px] long-text">{sponsor.blurb}</p>}
      <p>
        <a href={sponsor.website} target="_blank" rel="noopener noreferrer sponsored" className="inline-flex min-h-12 items-center gap-2 font-semibold text-ink underline underline-offset-[3px]">
          {sponsor.cta_label}<Icon name="arrowRight" size={18} /><span className="sr-only"> (opens {hostOf(sponsor.website)} in a new tab)</span>
        </a>
      </p>
    </aside>
  );
}
