import type { BizCard } from "../domain/types";
import { ACCEPTING, starsText } from "../domain/words";
import { Badge } from "@core/ui/badge";

/** What members and the business itself add to a row in the public directory. */
export function ListingExtras({ c }: { c: BizCard | undefined }) {
  if (!c) return null;
  const stars = starsText(c.stars, c.reviews);
  return (
    <>
      {stars && <span className="block text-[15px] font-semibold">{stars}, from members</span>}
      <span className="mt-1 flex flex-wrap gap-1 empty:hidden">{c.accepting && <Badge tone={ACCEPTING[c.accepting].tone}>{ACCEPTING[c.accepting].label}</Badge>}{c.open_now && <Badge tone="ok">Open now</Badge>}{c.comes_to_you && <Badge>Comes to you</Badge>}</span>
    </>
  );
}
