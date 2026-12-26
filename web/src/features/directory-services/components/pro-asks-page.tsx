import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { LoadFailed } from "@/components/social/states";
import { asksFor } from "../data/work";
import type { ProAsk } from "../domain/types";
import { dayText, placeText, QUOTE_STATE } from "../domain/words";
import { Part, Quiet, Row } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";

const waits = (a: ProAsk) => a.state_now === "open" && !a.quote && a.mine?.state !== "passed";
function AskRow({ a, at }: { a: ProAsk; at: string }) {
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2"><Link href={`${at}/asks/${a.id}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{a.what}</Link>{a.quote ? <Badge tone={a.quote.state === "accepted" ? "ok" : "neutral"}>{QUOTE_STATE[a.quote.state]}</Badge> : a.mine?.state === "passed" ? <Badge>You passed</Badge> : a.state_now !== "open" ? <Badge>Closed</Badge> : !a.mine?.seen_at && <Badge tone="teal">New</Badge>}</div>
      <p className="text-[15px] text-muted">{[a.who, placeText(a), dayText(a.at)].filter(Boolean).join(" · ")}</p>
    </Row>
  );
}
/** Requests sent to this business, and open ones nearby it could answer. */
export async function ProAsksPage({ params }: { params: Promise<{ id: string }> }) {
  const b = await needBusiness((await params).id), at = `/directory/pro/${b.id}`, list = await asksFor(b.id);
  const mine = list.rows.filter((a) => a.sent_to_us && waits(a)), near = list.rows.filter((a) => !a.sent_to_us && waits(a)), done = list.rows.filter((a) => !waits(a));
  return (
    <ProFrame b={b} tab="asks">
      {list.state === "error" ? <LoadFailed what="the requests" href={`${at}/asks`} /> : (
        <>
          <Part id="ours" title="Sent to you">{mine.length ? <ul className="grid gap-2">{mine.map((a) => <AskRow key={a.id} a={a} at={at} />)}</ul> : <Quiet>Nothing waiting. New requests show here and you get an alert.</Quiet>}</Part>
          <Part id="near" title="Open requests near you" sub="Sent to every pro who does this work.">{near.length ? <ul className="grid gap-2">{near.map((a) => <AskRow key={a.id} a={a} at={at} />)}</ul> : <Quiet>None right now. Your kind, town and how far you travel decide what shows here: <Link href={`${at}/page`}>check your page</Link>.</Quiet>}</Part>
          {done.length > 0 && <Part id="done" title="Answered and closed"><ul className="grid gap-2">{done.map((a) => <AskRow key={a.id} a={a} at={at} />)}</ul></Part>}
        </>
      )}
    </ProFrame>
  );
}
