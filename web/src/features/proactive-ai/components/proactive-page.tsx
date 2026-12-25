import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { channelAllowed, claimGreeting, daysheetCard } from "../domain/nudge-cards";
import { myReminders } from "@features/today-reminders/server";
import { readClaimNews } from "../server/read-claim-news";
import { listNudges, listProactiveGreetings, readProactiveOptIn } from "../server/read-nudges";

export const proactiveMetadata: Metadata = { title: "Proactive cards" };

function safeCardHref(href?: string | null): string {
  const trimmed = (href ?? "").trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) return trimmed;
  return "/today";
}

export async function ProactivePage() {
  const [nudges, optIn, greetings, reminders, claims] = await Promise.all([
    listNudges(),
    readProactiveOptIn(),
    listProactiveGreetings(),
    myReminders(),
    readClaimNews(),
  ]);
  const canShowDaySheet = channelAllowed(optIn, "daysheet");
  const pushOn = channelAllowed(optIn, "push");
  const smsOn = channelAllowed(optIn, "sms");
  const liveGreeting = greetings.rows[0];
  const greeting = claimGreeting(
    Array.isArray(liveGreeting?.filled_facts) ? liveGreeting.filled_facts : [],
    Array.isArray(liveGreeting?.missing_gaps) && liveGreeting.missing_gaps.length > 0
      ? liveGreeting.missing_gaps
      : [],
    Array.isArray(liveGreeting?.invite_uuids) ? liveGreeting.invite_uuids : [],
  );
  const cards = canShowDaySheet
    ? [
      ...claims.rows.map((c) => ({ id: c.id, card: daysheetCard("claim", c.title, safeCardHref(c.link)) })),
      ...reminders.rows.map((r) => ({ id: r.id, card: daysheetCard(r.kind, r.title, "/reminders") })),
      ...nudges.rows.map((n) => ({ id: n.id, card: daysheetCard("daysheet", n.card_title ?? "Open card", safeCardHref(n.href)) })),
    ]
    : [];
  const failed = [nudges, reminders, claims].some((r) => r.state === "error");
  const hasGreetingSummary =
    greeting.filled.length > 0 || greeting.invites.length > 0 || (liveGreeting != null && greeting.reward);
  return (
    <>
      <PageHeader title="DaySheet cards" sub="Your reminders that are due, and news about pages you claimed." />
      {optIn.state === "error"
        ? <ErrorState title="Channel preferences didn't load" body="Reload the page to check Push and SMS opt-in status." />
        : (
          <p className="mb-4 text-[15px] text-muted">
            Channels · DaySheet: On · Push: {pushOn ? "Opted in" : "Off"} · SMS: {smsOn ? "Opted in" : "Off"}
          </p>
        )}
      {greetings.state === "error"
        ? <ErrorState title="Claim greeting didn't load" body="Reload the page to try again." />
        : hasGreetingSummary ? (
          <section className="mb-4 rounded-[12px] border border-line p-4">
            {greeting.filled.length > 0 ? (
              <p className="text-[15px]">Claimed facts: {greeting.filled.join(" · ")}</p>
            ) : null}
            {liveGreeting != null && greeting.reward ? (
              <p className="mt-1 text-[15px] text-muted">Answer-for-Reward gaps: {greeting.gaps.join(" · ")}</p>
            ) : null}
            {greeting.invites.length > 0 ? (
              <p className="mt-1 text-[15px] text-muted">Graph invites ready: {greeting.invites.length}</p>
            ) : null}
          </section>
        ) : null}
      {failed
        ? <ErrorState title="DaySheet cards didn't load" body="Reload the page to try again." />
        : cards.length === 0
          ? <EmptyState icon="clock" title="No cards waiting" body={greeting.gaps[0] ?? "Reminders you set show here when they are due."} />
          : cards.map(({ id, card }) => (
            <a key={id} href={card.href} className="mb-3 block rounded-[12px] border border-line p-4 no-underline">
              <p className="font-semibold">{card.title}</p>
            </a>
          ))}
    </>
  );
}
