import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { Photo } from "@core/ui/photo";
import { SERVICE_LABEL } from "@/components/directory/kinds";
import { saveToMyPros } from "../actions/save-to-my-pros";
import type { BizCard, Found } from "../domain/types";
import { placeText } from "../domain/words";
import { BizBadges } from "./biz-badges";
import { BizForm } from "./biz-form";

const milesAway = (m: number) => (m < 1 ? "Under 1 mile away" : m === 1 ? "1 mile away" : `${m} miles away`);

/** One business that runs its own page: what people pick by, and the three things to do. */
export function ProCard({ e, card }: { e: Found; card?: BizCard }) {
  const href = `/profiles/${e.slug}`;
  return (
    <article aria-labelledby={`d-${e.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="flex gap-3">
        {card?.photo_url && <Photo src={card.photo_url} alt="" className="h-20 w-20 shrink-0 rounded-[12px] border border-line object-cover" />}
        <div className="grid min-w-0 gap-1">
          <p className="flex flex-wrap items-center gap-2"><Badge tone="teal">{SERVICE_LABEL[e.service_kind] ?? "Horse business"}</Badge>{e.verified && <Badge tone="ok"><Icon name="check" size={14} />Verified</Badge>}{e.miles !== null && <span className="text-[14.5px] text-muted">{milesAway(e.miles)}</span>}</p>
          <h2 id={`d-${e.id}`} className="text-[19px] long-text"><Link href={href}>{e.name}</Link></h2>
          {placeText(e) && <p className="flex items-center gap-1 text-[15px] text-muted"><Icon name="pin" size={16} />{placeText(e)}</p>}
        </div>
      </div>
      {card && <BizBadges f={card} />}
      {e.about && <p className="text-[15.5px] text-muted long-text">{e.about}</p>}
      <div className="flex flex-wrap items-start gap-2">
        <ButtonLink href={href} size="sm" variant="primary" aria-label={`Open page: ${e.name}`}>Open page</ButtonLink>
        <ButtonLink href={`/messages/new?profile=${encodeURIComponent(e.slug)}`} size="sm" icon="envelope" aria-label={`Message ${e.name}`}>Message</ButtonLink>

        {e.saved ? <ButtonLink href="/directory/saved" size="sm" variant="ghost" icon="check">In my pros</ButtonLink>
          : <BizForm action={saveToMyPros} submit="Save to my pros" label={`Save to my pros: ${e.name}`} hidden={{ page: e.id }} variant="secondary" size="sm" icon="plus" after="done" />}
      </div>
    </article>
  );
}
