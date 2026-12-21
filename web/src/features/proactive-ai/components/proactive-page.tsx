import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { channelAllowed, claimGreeting, daysheetCard } from "../domain/nudge-cards";
import { listNudges } from "../server/read-nudges";

export const proactiveMetadata: Metadata = { title: "Proactive cards" };

function safeCardHref(href?: string | null): string {
  const trimmed = (href ?? "").trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) return trimmed;
  return "/today";
}

export async function ProactivePage() {
  const nudges = await listNudges();
  const canShowDaySheet = channelAllowed({ push_on: false, sms_on: false }, "daysheet");
  const greeting = claimGreeting(
    [],
    nudges.rows.length === 0 ? ["Coggins, ShowDay, earnings, and match alerts land here."] : [],
    [],
  );
  const cards = canShowDaySheet
    ? nudges.rows.map((n) => ({
      id: n.id,
      card: daysheetCard("daysheet", n.card_title ?? "Open card", safeCardHref(n.href)),
    }))
    : [];
  return (
    <>
      <PageHeader title="DaySheet cards" sub="One-tap cards from claimed graphs. Push and SMS stay opt-in." />
      {cards.length === 0
        ? <EmptyState icon="clock" title="No cards waiting" body={greeting.gaps[0] ?? "Coggins, ShowDay, earnings, and match alerts land here."} />
        : cards.map(({ id, card }) => (
          <a key={id} href={card.href} className="mb-3 block rounded-[12px] border border-line p-4 no-underline">
            <p className="font-semibold">{card.title}</p>
          </a>
        ))}
    </>
  );
}
