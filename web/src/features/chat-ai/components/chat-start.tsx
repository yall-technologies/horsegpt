"use client";
import { useT } from "@core/i18n/client";

// Things to try on an empty chat. One that ends in a space waits for the member to finish it; the rest send as they are.
const STARTERS = [
  ["chat.startHorse", "chat.startHorseAsk"], ["chat.startDue", "chat.startDueAsk"],
  ["chat.startShows", "chat.startShowsAsk"], ["chat.startCare", "chat.startCareAsk"],
] as const;

export function ChatStart({ onAsk, onFill }: { onAsk: (text: string) => void; onFill: (text: string) => void }) {
  const t = useT();
  return (
    <ul aria-label={t("chat.startLabel")} data-no-swipe className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 md:mx-0 md:mb-0 md:mt-4 md:flex-wrap md:justify-center md:px-0">
      {STARTERS.map(([label, words]) => {
        const ask = t(words);
        return (
          <li key={label} className="shrink-0">
            <button type="button" onClick={() => (ask.endsWith(" ") ? onFill(ask) : onAsk(ask))}
              className="min-h-11 rounded-full border border-line-strong px-4 text-[15px] text-ink hover:bg-soft">{t(label)}</button>
          </li>
        );
      })}
    </ul>
  );
}
