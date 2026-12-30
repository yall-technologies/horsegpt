"use client";
import { useState, useTransition } from "react";
import { Badge, Button, ButtonLink, Card, Icon } from "@core/ui";
import { actOnCard } from "../actions/act-on-card";
import { askHref, lookOf, safeCardHref, type CardAct, type ProactiveCard } from "../domain/nudge-cards";

const AFTER: Partial<Record<CardAct, string>> = { done: "Marked done.", dismiss: "Card taken away.", snooze: "Put off. It comes back in a few days." };

export function AheadCard({ card, day }: { card: ProactiveCard; day: string | null }) {
  const [closed, setClosed] = useState<CardAct | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const look = lookOf(card.slug, card.label);
  const act = (a: CardAct) => start(async () => {
    const ok = await actOnCard(card.id, a);
    setFailed(!ok);
    if (ok) setClosed(a === "undo" ? null : a);
  });
  if (closed) {
    return (
      <Card tone="cream" className="flex flex-wrap items-center justify-between gap-3" role="status">
        <p>{AFTER[closed]}</p>
        <Button size="sm" icon="retry" disabled={busy} onClick={() => act("undo")}>Undo</Button>
      </Card>
    );
  }
  return (
    <Card className="grid gap-3">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={look.icon} size={24} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px]">{look.title}</h2>
          {card.subject && <p className="long-text font-semibold">{card.subject}</p>}
          {day && <p className="text-muted">{look.when && <><span>{look.when}</span>{" "}</>}<span>{day}</span></p>}
          {card.facts.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{card.facts.map((f) => <Badge key={f}>{f}</Badge>)}</div>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink size="sm" variant="primary" href={safeCardHref(card.href)}>{look.go}</ButtonLink>
        {card.ask && <ButtonLink size="sm" icon="sparkles" href={askHref(card.ask)}>Ask HorseGPT</ButtonLink>}
        <Button size="sm" icon="check" disabled={busy} onClick={() => act("done")}>Done</Button>
        <Button size="sm" icon="clock" variant="ghost" disabled={busy} onClick={() => act("snooze")}>Later</Button>
        <Button size="sm" icon="close" variant="ghost" disabled={busy} onClick={() => act("dismiss")}>Not for me</Button>
      </div>
      {failed && <p role="alert" className="text-error">That didn&apos;t save. Try again.</p>}
    </Card>
  );
}
