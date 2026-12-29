import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { AheadList } from "./ahead-list";
import { CardKinds } from "./card-kinds";
import { readCardKinds } from "../services/read-card-kinds";
import { readCards } from "../services/read-cards";

export const proactiveMetadata: Metadata = { title: "Thinking ahead" };

export async function ProactivePage() {
  const cards = await readCards();
  const kinds = await readCardKinds();
  return (
    <>
      <PageHeader title="Thinking ahead" sub="What your own records say is coming up. These cards don't use your AI questions." />
      {cards.state === "error"
        ? <ErrorState title="Your cards didn't load" body="Reload the page to try again." />
        : cards.rows.length === 0
          ? <EmptyState icon="sparkles" title="Nothing coming up" body="When a Coggins runs out, care is due, entries close or a horse is missing facts, it shows here." action={{ label: "Open Today", href: "/today" }} />
          : <AheadList cards={cards.rows} />}
      {kinds.rows.length > 0 && <CardKinds kinds={kinds.rows} />}
    </>
  );
}
