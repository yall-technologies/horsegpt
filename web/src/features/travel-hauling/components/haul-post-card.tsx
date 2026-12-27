import Link from "next/link";
import { ActionButton } from "@/components/travel/action-button";
import { HaulContact } from "@/components/travel/haul-forms";
import { Badge, Button, Card } from "@core/ui";
import { closeHaulAction } from "@/app/(app)/travel/actions";
import { longDate } from "@/lib/care-dates";
import type { HaulPost } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { reopenHaulAction } from "../actions/reopen-haul";
import type { HaulExtras } from "../data/haul-requests";
import type { HaulRecord } from "../data/reviews";
import type { haulerRecords } from "../server/hauler-records";
import { money } from "../domain/form";
import { PRICE_KINDS, TRAILER_TYPES, wordFor } from "../domain/words";
import { HaulAskForm } from "./haul-ask-form";
import type { MyHorse } from "./haul-ask-horses";
import { HaulEditPost } from "./haul-edit-post";
import { HaulerBadge } from "./hauler-badge";
import { haulRecordWords } from "./haul-words";

export type BoardFacts = {
  today: string; extras: Map<string, HaulExtras>; left: Map<string, number>; records: Map<string, HaulRecord>; checked: Awaited<ReturnType<typeof haulerRecords>>;
  horses: MyHorse[]; canAsk: boolean;
};
const place = (city: string | null, state: string) => (city ? `${city}, ${state}` : stateName(state));

function priceWords(x?: HaulExtras): string | null {
  if (!x || (x.price_cents === null && !x.price_kind)) return null;
  if (x.price_cents === null || x.price_kind === "ask" || x.price_kind === "share_fuel") return x.price_kind === "share_fuel" ? "Share the fuel" : "Ask for a price";
  return `${money(x.price_cents)} ${x.price_kind ? wordFor(PRICE_KINDS, x.price_kind) : ""}`.trim();
}
function spaceWords(p: HaulPost, left: number | undefined): string | null {
  if (!p.spaces) return null;
  if (p.kind === "need_ride") return `${p.spaces} ${p.spaces === 1 ? "horse" : "horses"}`;
  const n = left ?? p.spaces;
  return n === 0 ? "Full" : `${n} ${n === 1 ? "space" : "spaces"} left`;
}

function MyPostTools({ p, x, today }: { p: HaulPost; x?: HaulExtras; today: string }) {
  return (
    <div className="grid gap-2">
      <HaulEditPost postId={p.id} today={today} values={{ ...p, priceCents: x?.price_cents ?? null, priceKind: x?.price_kind ?? null, trailerType: x?.trailer_type ?? null }} />
      {p.status === "open" ? (
        <form action={closeHaulAction}><input type="hidden" name="post" value={p.id} /><Button type="submit" size="sm" variant="secondary" icon="check">Close this post</Button></form>
      ) : <ActionButton action={reopenHaulAction} hidden={{ post: p.id }} label="Open it again" busy="Opening…" icon="retry" />}
    </div>
  );
}

export function HaulPostCard({ p, facts }: { p: HaulPost; facts: BoardFacts }) {
  const route = `${place(p.fromCity, p.fromState)} to ${place(p.toCity, p.toState)}`;
  const x = facts.extras.get(p.id);
  const room = p.kind === "have_room";
  const full = room && facts.left.get(p.id) === 0;
  const lines = [`Leaving ${longDate(p.leaveOn)}`, spaceWords(p, facts.left.get(p.id)), priceWords(x), x?.trailer_type ? wordFor(TRAILER_TYPES, x.trailer_type) : null].filter(Boolean).join(" · ");
  return (
    <Card className="grid gap-2" aria-label={`${room ? "Has room" : "Needs a ride"}: ${route}`}>
      <div className="flex flex-wrap items-center gap-2">
        {room ? <Badge tone="teal">Has room</Badge> : <Badge tone="warn">Needs a ride</Badge>}
        {p.status === "closed" && <Badge>Closed</Badge>}
        {p.mine && <Badge tone="ok">Your post</Badge>}
      </div>
      <p className="text-[18px] font-bold long-text">{route}</p>
      <p className="text-muted">{lines}</p>
      <p className="text-[15px]">Posted by {p.mine ? "you" : <Link href={`/travel/haul/hauler/${p.authorId}`} className="font-semibold">{p.authorName}</Link>}{!p.mine && room ? ` · ${haulRecordWords(facts.records.get(p.authorId))}` : ""}</p>
      {room && <HaulerBadge record={facts.checked.get(p.authorId)} />}
      {p.notes && <p className="long-text whitespace-pre-line">{p.notes}</p>}
      {p.mine ? <MyPostTools p={p} x={x} today={facts.today} /> : (
        <>
          {facts.canAsk && !full && <HaulAskForm postId={p.id} offer={!room} horses={facts.horses} />}
          <HaulContact postId={p.id} name={p.authorName} route={route} date={longDate(p.leaveOn)} kind={p.kind} asksHere={facts.canAsk && !full} />
        </>
      )}
    </Card>
  );
}
