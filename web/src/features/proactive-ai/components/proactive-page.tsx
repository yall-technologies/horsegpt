import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { listNudges } from "../server/read-nudges";
import { channelAllowed, claimGreeting, daysheetCard } from "../domain/nudge-cards";

export const proactiveMetadata: Metadata = { title: "Proactive cards" };

export async function ProactivePage() {
  const nudges = await listNudges();
  return (
    <>
      <PageHeader title="DaySheet cards" sub="One-tap cards from claimed graphs. Push and SMS stay opt-in." />
      <p className="sr-only">{daysheetCard("care", "Care", "/today").href}{claimGreeting(["fact"], ["gap"], []).gaps.length}{String(channelAllowed({ push_on: false, sms_on: false }, "daysheet"))}</p>
      {nudges.rows.length === 0
        ? <EmptyState icon="clock" title="No cards waiting" body="Coggins, ShowDay, earnings, and match alerts land here." />
        : nudges.rows.map((n) => (
          <a key={n.id} href={n.href ?? "/today"} className="mb-3 block rounded-[12px] border border-line p-4 no-underline">
            <p className="font-semibold">{n.card_title ?? "Open card"}</p>
          </a>
        ))}
    </>
  );
}
