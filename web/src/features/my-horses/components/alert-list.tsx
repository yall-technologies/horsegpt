import Link from "next/link";
import { Icon, Photo } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import { horsePage } from "@/lib/horse-ref";
import { alertWord, type OpenAlert } from "../domain/alert";
import { looksLike, tagPage } from "../domain/tag-view";

/** Horses posted as missing or stolen. A card opens the tag page, where a sighting can be sent to the owner. */
export function AlertList({ alerts, photos }: { alerts: OpenAlert[]; photos: Map<string, string> }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2" data-testid="alert-list">
      {alerts.map((a) => {
        const looks = looksLike({ ...a, foal_year: null });
        const photo = photos.get(a.photo ?? "");
        return (
          <li key={a.animal_id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
            <div className="flex items-start gap-3">
              {photo ? <Photo src={photo} alt="" className="h-20 w-20 shrink-0 rounded-[12px] object-cover" />
                : <span aria-hidden="true" className="grid h-20 w-20 shrink-0 place-items-center rounded-[12px] border-[1.5px] border-dashed border-gold-line text-muted"><Icon name="horse" /></span>}
              <div className="min-w-0">
                <p className="font-bold text-error">{alertWord(a.kind)}</p>
                <h2 className="text-[19px] long-text">{a.barn_name || a.name}</h2>
                {looks && <p className="long-text">{looks}</p>}
              </div>
            </div>
            <p className="long-text">Last seen {fmtDay(a.seen_on)}, {a.place}</p>
            {a.markings && <p className="long-text">Markings: {a.markings}</p>}
            {a.details && <p className="long-text whitespace-pre-wrap">{a.details}</p>}
            <div className="flex flex-wrap gap-x-5">
              {a.token && <Link href={tagPage(a.token)} className="inline-flex min-h-12 items-center font-semibold">I&rsquo;ve seen this horse</Link>}
              <Link href={`${horsePage(a.animal_id)}/poster`} className="inline-flex min-h-12 items-center">Poster</Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
