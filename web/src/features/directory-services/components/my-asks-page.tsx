import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Tabs } from "@core/ui/tabs";
import { priceText } from "@/lib/booking-core";
import { LoadFailed } from "@/components/social/states";
import { myAsks } from "../data/work";
import type { MyAsk } from "../domain/types";
import { dayText } from "../domain/words";
import { BizFrame, Quiet, Row } from "./frame";

export const ASK_TABS = [{ key: "asks", href: "/directory/asks", label: "Requests" }, { key: "jobs", href: "/directory/asks/jobs", label: "Jobs" }, { key: "visits", href: "/directory/asks/visits", label: "Visits shared with me" }];
const STATE = { open: { label: "Open", tone: "teal" }, hired: { label: "Hired", tone: "ok" }, closed: { label: "Closed", tone: "neutral" } } as const;
function news(a: MyAsk): string {
  const quotes = a.sent_to.filter((s) => s.quote);
  if (!quotes.length) return a.sent_to.length ? `Sent to ${a.sent_to.length}. No quotes yet.` : "Sent to every pro nearby. No quotes yet.";
  const least = Math.min(...quotes.map((s) => s.quote?.total_cents ?? 0));
  return `${quotes.length} ${quotes.length === 1 ? "quote" : "quotes"}, from ${priceText(least)}.`;
}

export async function MyAsksPage() {
  const list = await myAsks();
  return (
    <BizFrame title="My requests and jobs" back={{ href: "/directory", label: "Find a pro" }} action={<ButtonLink href="/directory/ask" variant="primary" icon="plus">New request</ButtonLink>}>
      <Tabs label="Requests and jobs" current="asks" items={ASK_TABS} />
      {list.state === "error" ? <LoadFailed what="your requests" href="/directory/asks" /> : list.rows.length === 0 ? <Quiet>Nothing asked yet. Say what you need once and pros send you prices.</Quiet> : (
        <ul className="grid gap-2" aria-label="My requests">
          {list.rows.map((a) => <Row key={a.id}><div className="flex flex-wrap items-center gap-2"><Link href={`/directory/asks/${a.id}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{a.what}</Link><Badge tone={STATE[a.state_now].tone}>{STATE[a.state_now].label}</Badge></div><p>{news(a)}</p><p className="text-[14.5px] text-muted">Asked {dayText(a.at)}{a.state_now === "open" ? `, closes ${dayText(a.closes_at)}` : ""}</p></Row>)}
        </ul>
      )}
    </BizFrame>
  );
}
