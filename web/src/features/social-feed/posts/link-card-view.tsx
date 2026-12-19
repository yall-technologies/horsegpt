import { Photo } from "@core/ui";
import type { LinkCard } from "../feed/link-cards";

// SO-14: a pasted link shown as a card (picture, title, site). Opens in a new tab; no tracking added.
export function LinkCardView({ card }: { card: LinkCard }) {
  return (
    <a href={card.url} target="_blank" rel="noopener noreferrer nofollow ugc"
      className="grid overflow-hidden rounded-[14px] border border-line bg-card text-ink no-underline hover:bg-soft sm:grid-cols-[160px_minmax(0,1fr)]">
      {card.image_url && <Photo src={card.image_url} alt="" className="h-40 w-full object-cover sm:h-full" />}
      <span className="grid content-center gap-1 p-3">
        <span className="text-[14px] text-muted">{card.site}</span>
        <span className="font-semibold long-text">{card.title}</span>
        {card.description && <span className="line-clamp-2 text-[14.5px] text-muted">{card.description}</span>}
        <span className="sr-only">(opens a new tab)</span>
      </span>
    </a>
  );
}
