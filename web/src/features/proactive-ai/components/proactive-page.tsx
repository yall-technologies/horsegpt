import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { listNudges } from "../server/read-nudges";

export const proactiveMetadata: Metadata = { title: "Proactive cards" };

function safeCardHref(href?: string | null): string {
  const trimmed = (href ?? "").trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) return trimmed;
  return "/today";
}

export async function ProactivePage() {
  const nudges = await listNudges();
  return (
    <>
      <PageHeader title="DaySheet cards" sub="One-tap cards from claimed graphs. Push and SMS stay opt-in." />
      {nudges.rows.length === 0
        ? <EmptyState icon="clock" title="No cards waiting" body="Coggins, ShowDay, earnings, and match alerts land here." />
        : nudges.rows.map((n) => (
          <a key={n.id} href={safeCardHref(n.href)} className="mb-3 block rounded-[12px] border border-line p-4 no-underline">
            <p className="font-semibold">{n.card_title ?? "Open card"}</p>
          </a>
        ))}
    </>
  );
}
