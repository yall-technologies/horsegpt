import { Badge } from "@core/ui/badge";
import { Photo } from "@core/ui/photo";
import { photoLinks } from "../data/photos";
import type { BizTerms } from "../data/terms";
import type { Ask } from "../domain/types";
import { dayText, placeText } from "../domain/words";

/** What was asked, the same words for the member and the business. */
export async function AskFacts({ a, terms }: { a: Ask; terms: BizTerms }) {
  const links = await photoLinks(a.photos, "records");
  const facts = [a.readiness && terms.label("readiness", a.readiness), a.when_text, placeText(a), a.horse_names ?? (a.horses ? `${a.horses} horses` : null), a.travel_day && `For ${dayText(a.travel_day.day)}, ${a.travel_day.area}`].filter(Boolean);
  return (
    <div className="grid gap-2">
      <p className="flex flex-wrap gap-1.5">{facts.map((f) => <Badge key={String(f)}>{f}</Badge>)}</p>
      {a.details && <p className="whitespace-pre-wrap long-text">{a.details}</p>}
      {a.photos.length > 0 && <ul className="flex gap-2 overflow-x-auto">{a.photos.map((p, i) => <li key={p}><a href={links[p]} target="_blank" rel="noopener noreferrer"><Photo src={links[p]} alt={`Photo ${i + 1} of what they need`} className="h-[120px] w-[150px] rounded-[12px] border border-line object-cover" /></a></li>)}</ul>}
    </div>
  );
}
