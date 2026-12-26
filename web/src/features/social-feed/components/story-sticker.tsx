"use client";
import type { Sticker } from "@/lib/social-more";
import { buttonClass } from "@core/ui/button";
import { useBrowserValue } from "@core/ui/use-browser-value";

const MINUTE_MS = 60_000, HOUR = 60, DAY = 1440;
/** "2 days 4 h", "3 h 5 min", "12 min", or nothing once it has passed. */
export function timeLeft(at: string, now: number): string | null {
  const m = Math.ceil((Date.parse(at) - now) / MINUTE_MS);
  if (!(m > 0)) return null;
  const d = Math.floor(m / DAY), h = Math.floor((m % DAY) / HOUR);
  return d ? `${d} ${d === 1 ? "day" : "days"} ${h} h` : h ? `${h} h ${m % HOUR} min` : `${m} min`;
}

/** A countdown, a link or a question on a story. A question is answered in a message to whoever asked. */
export function StorySticker({ sticker, answerTo }: { sticker: Sticker; answerTo: string | null }) {
  const left = useBrowserValue(() => (sticker.at ? timeLeft(sticker.at, Date.now()) ?? "It's time" : ""), "");
  if (sticker.kind === "countdown") return <p className="mx-4 grid justify-items-center rounded-[14px] border border-gold-line bg-gold-soft p-3 text-center"><span className="font-semibold">{sticker.label}</span><span className="num text-[22px] font-bold">{left}</span></p>;
  if (sticker.kind === "link") return sticker.url ? <a href={sticker.url} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass("gold", "md", "mx-4 justify-self-start")}>{sticker.label}</a> : null;
  return (
    <div className="mx-4 grid gap-2 rounded-[14px] border border-line bg-side p-3"><p className="font-semibold">{sticker.label}</p>
      {answerTo && <a href={`/messages/new?to=${answerTo}`} className={buttonClass("primary", "sm", "justify-self-start")}>Answer in a message</a>}</div>
  );
}
