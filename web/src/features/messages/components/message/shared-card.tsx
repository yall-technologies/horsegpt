import Link from "next/link";
import { Icon, type IconName } from "@core/ui";
import { ICON } from "../../config/ui";
import type { CardKind, ChatCard, ChatMessage } from "../../domain/types";
import { PollBox } from "./poll-box";

const LOOK: Record<Exclude<CardKind, "poll" | "checklist">, { icon: IconName; label: string }> = {
  animal: { icon: "horse", label: "Horse" }, profile: { icon: "farm", label: "Page" }, event: { icon: "calendar", label: "Event" }, place: { icon: "pin", label: "Place" },
};
const BOX = "flex min-h-14 min-w-52 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2 text-ink no-underline hover:bg-soft";
const mapLink = (c: ChatCard) => `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;

/** A horse, page, event or place shared in a chat, or a poll or checklist to answer. */
export function SharedCard({ m, card, refresh }: { m: Pick<ChatMessage, "id" | "mine" | "votes">; card: ChatCard; refresh: () => Promise<void> }) {
  if (card.kind === "poll" || card.kind === "checklist") return <PollBox m={m} card={card} refresh={refresh} />;
  const look = LOOK[card.kind];
  if (!look) return null;
  const inside = (
    <>
      <Icon name={look.icon} size={ICON.big} className="shrink-0 text-teal" />
      <span className="grid min-w-0"><span className="text-[13.5px] text-muted">{look.label}</span><span className="font-semibold long-text">{card.title}</span>{card.sub ? <span className="text-[14px] text-muted">{card.sub}</span> : null}</span>
    </>
  );
  if (card.kind === "place") return <a href={mapLink(card)} target="_blank" rel="noopener noreferrer" className={BOX}>{inside}</a>;
  return card.link ? <Link href={card.link} className={BOX}>{inside}</Link> : <div className={BOX}>{inside}</div>;
}
