import Link from "next/link";
import { Badge, ButtonLink, Icon } from "@/components/ui";
import type { DirEntry } from "@/lib/data/directory";
import { SERVICE_LABEL } from "./kinds";
import { SaveProButton } from "./save-button";

// One listed business: what it does, where, and the three things to do: open the page, message, save.
export function DirCard({ e }: { e: DirEntry }) {
  const place = [e.city, e.state].filter(Boolean).join(", ");
  return (
    <article aria-labelledby={`d-${e.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="grid gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone="teal">{SERVICE_LABEL[e.service_kind] ?? "Horse business"}</Badge>
          {e.verified && <Badge tone="ok"><Icon name="check" size={14} />Verified</Badge>}
          {e.distance_km !== null && <span className="text-[14.5px] text-muted">{e.distance_km < 1 ? "Under 1 km" : `${e.distance_km} km`} away</span>}
        </p>
        <h2 id={`d-${e.id}`} className="text-[19px] long-text"><Link href={`/profiles/${e.slug}`}>{e.name}</Link></h2>
        {place && <p className="flex items-center gap-1 text-[15px] text-muted"><Icon name="pin" size={16} />{place}</p>}
        {e.about && <p className="text-[15.5px] text-muted long-text">{e.about}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`/profiles/${e.slug}`} size="sm" variant="primary" aria-label={`Open ${e.name}'s page`}>Open page</ButtonLink>
        <ButtonLink href={`/messages/new?profile=${encodeURIComponent(e.slug)}`} size="sm" icon="envelope" aria-label={`Message ${e.name}`}>Message</ButtonLink>
        <SaveProButton profileId={e.id} name={e.name} saved={e.saved} />
      </div>
    </article>
  );
}
