import type { Metadata } from "next";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { CardForm, RemoveCard } from "@/components/community/meet-forms";
import { BackLink, Hint, LoadFailed } from "@/components/community/view";
import { amIMinor, myCards } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Your card" };

export default async function CardPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  const minor = await amIMinor();
  const kind = sp.kind === "dating" ? "dating" : "buddy";
  const back = <BackLink href={`/community/meet?mode=${kind}`}>Meet horse people</BackLink>;
  if (kind === "dating" && minor !== false) {
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <PageHeader title="Dating card" />
        {minor === null ? <LoadFailed what="Your account" href="/community/meet/card?kind=dating" />
          : <EmptyState icon="lock" title="Dating is for adults" body="Ride buddies is open to every member." action={{ label: "Find ride buddies", href: "/community/meet" }} />}
      </div>
    );
  }
  const cards = await myCards();
  const existing = cards.rows.find((c) => c.kind === kind);
  return (
    <div className="mx-auto max-w-2xl">
      {back}
      <PageHeader title={kind === "dating" ? "Your dating card" : "Your ride buddy card"}
        sub={kind === "dating" ? "Only adults who also opted in to dating see this card. Under-18 members never see it." : "Members looking for ride buddies see this card. When you both wave, you can message."} />
      {cards.state === "error" ? <LoadFailed what="Your card" href={`/community/meet/card?kind=${kind}`} /> : (
        <div className="grid gap-5">
          <Hint>Your card shows the name you use on HorseGPT, never your email or phone. Members under 18 show initials only.</Hint>
          <CardForm kind={kind} existing={existing} />
          {existing && <Card tone="cream"><h2 className="mb-2 text-[17px]">Remove your card</h2><p className="mb-3 text-[15px] text-muted">Removes your card and hides your waves.</p><RemoveCard kind={kind} /></Card>}
        </div>
      )}
    </div>
  );
}
