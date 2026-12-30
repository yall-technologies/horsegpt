import { getLang } from "@core/i18n/server";
import { AheadCard } from "./ahead-card";
import type { ProactiveCard } from "../domain/nudge-cards";

const LOCALE = { en: "en-US", es: "es-US" } as const;

export async function AheadList({ cards }: { cards: ProactiveCard[] }) {
  const lang = await getLang();
  const day = new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {cards.map((c) => <li key={c.id}><AheadCard card={c} day={c.due_on ? day.format(new Date(c.due_on)) : null} /></li>)}
    </ul>
  );
}
