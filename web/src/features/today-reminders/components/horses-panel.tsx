import Link from "next/link";
import type { Horse } from "@/lib/data/care";
import type { Lang, makeT } from "@core/i18n";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import type { Occurrence } from "../data/calendar-types";
import { HorseStatus, type HorseNames } from "./due-list";

/** My horses on Today, each with the next thing due. */
export function HorsesPanel({ horses, names, items, today, shown, t, lang }: { horses: Horse[]; names: HorseNames; items: Occurrence[]; today: string; shown: number; t: ReturnType<typeof makeT>; lang: Lang }) {
  return (
    <section aria-labelledby="h-horses" className="content-start">
      <div className="mb-2.5 flex items-center gap-3">
        <h2 id="h-horses" className="flex-1">{t("today.horsesHeading")}</h2>
        <ButtonLink href="/horses" size="sm">{t("today.seeAll")}</ButtonLink>
      </div>
      <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
        {horses.slice(0, shown).map((h) => (
          <li key={h.id} className="border-b border-line last:border-b-0">
            <Link href={`/care/${h.id}`} className="flex gap-3.5 px-4 py-3.5 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-dashed border-line text-muted">
                <Icon name="horse" size={22} />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-bold long-text">{names.get(h.id)}</span>
                <span className="text-[15px] text-muted long-text">
                  {[h.barnName && !names.get(h.id)?.includes(h.name) ? h.name : null, h.breed, h.color, h.foalYear].filter(Boolean).join(" · ") || t("today.noDetails")}
                </span>
                <HorseStatus next={items.find((o) => o.animalIds.includes(h.id)) ?? null} today={today} lang={lang} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {horses.length > shown && <p className="mt-2"><Link href="/care">{t("today.seeAllN", { n: horses.length })}</Link></p>}
    </section>
  );
}
