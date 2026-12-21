import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { channelAllowed, claimGreeting, daysheetCard } from "../domain/nudge-cards";
import { listNudges, listProactiveGreetings, readProactiveOptIn } from "../server/read-nudges";

export const proactiveMetadata: Metadata = { title: "Proactive cards" };

function safeCardHref(href?: string | null): string {
  const trimmed = (href ?? "").trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) return trimmed;
  return "/today";
}

export async function ProactivePage() {
  const [nudges, optIn, greetings] = await Promise.all([
    listNudges(),
    readProactiveOptIn(),
    listProactiveGreetings(),
  ]);
  const canShowDaySheet = channelAllowed(optIn, "daysheet");
  const pushOn = channelAllowed(optIn, "push");
  const smsOn = channelAllowed(optIn, "sms");
  const liveGreeting = greetings.rows[0];
  const greeting = claimGreeting(
    Array.isArray(liveGreeting?.filled_facts) ? liveGreeting.filled_facts : [],
    Array.isArray(liveGreeting?.missing_gaps) && liveGreeting.missing_gaps.length > 0
      ? liveGreeting.missing_gaps
      : nudges.rows.length === 0 ? ["Coggins, ShowDay, earnings, and match alerts land here."] : [],
    Array.isArray(liveGreeting?.invite_uuids) ? liveGreeting.invite_uuids : [],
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
      <p className="mb-4 text-[15px] text-muted">
        Channels · DaySheet: On · Push: {pushOn ? "Opted in" : "Off"} · SMS: {smsOn ? "Opted in" : "Off"}
      </p>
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
