import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { answerAsk } from "../actions/work-actions";
import { isId } from "../data/form";
import { bizTerms } from "../data/terms";
import { myAsks } from "../data/work";
import { QUOTE_STATE, starsText } from "../domain/words";
import { AskFacts } from "./ask-facts";
import { BizForm } from "./biz-form";
import { BizFrame, Part, Quiet, Row } from "./frame";
import { QuoteBody } from "./quote-lines";

const WAITING = { sent: "No answer yet", quoted: "Sent a quote", passed: "Can't take this one" } as const;

/** One request with every price side by side, and a yes that starts the job. */
export async function MyAskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const [list, terms] = await Promise.all([myAsks(id), bizTerms()]);
  const a = list.rows[0];
  if (!a) notFound();
  const open = a.state_now === "open", job = a.sent_to.find((s) => s.job);
  const quotes = a.sent_to.filter((s) => s.quote).sort((x, y) => (x.quote?.total_cents ?? 0) - (y.quote?.total_cents ?? 0)), rest = a.sent_to.filter((s) => !s.quote);
  return (
    <BizFrame title={a.what} back={{ href: "/directory/asks", label: "My requests" }}>
      <AskFacts a={a} terms={terms} />
      {job && <p className="notice">You hired {job.name}. <Link href="/directory/asks/jobs">See the job</Link></p>}
      <Part id="quotes" title={quotes.length ? `Quotes (${quotes.length})` : "Quotes"} sub={quotes.length > 1 ? "Lowest price first. The lowest isn't always the best: open their page and read the reviews." : undefined}>
        {!quotes.length ? <Quiet>{open ? "Nobody has answered yet. You get an alert when a price comes in." : "No quotes came in before this closed."}</Quiet> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {quotes.map((s) => s.quote && (
              <Row key={s.id} className="content-start">
                <div className="flex flex-wrap items-center gap-2"><Link href={`/profiles/${s.slug}`} className="text-[18px] font-semibold long-text">{s.name}</Link>{s.quote.state !== "sent" && <Badge tone={s.quote.state === "accepted" ? "ok" : "neutral"}>{QUOTE_STATE[s.quote.state]}</Badge>}</div>
                <p className="text-[15px] text-muted">{starsText(s.stars, s.reviews) ?? "No reviews from members yet"}</p>
                <QuoteBody q={s.quote} />
                {open && s.quote.state === "sent" && (s.quote.late ? <p className="text-muted">This quote ran out. Message them for a new one.</p> : <BizForm action={answerAsk} submit="Say yes to this one" sure="Tap again to hire them" hidden={{ ask: a.id, quote: s.quote.id, what: "accept" }} />)}
                <div className="flex flex-wrap items-start gap-2"><ButtonLink href={`/messages/new?profile=${encodeURIComponent(s.slug)}`} size="sm" icon="envelope" aria-label={`Message ${s.name}`}>Message</ButtonLink>{open && s.quote.state === "sent" && <BizForm action={answerAsk} submit="No thanks" label={`Turn down ${s.name}`} hidden={{ ask: a.id, quote: s.quote.id, what: "decline" }} variant="ghost" size="sm" />}</div>
              </Row>
            ))}
          </ul>
        )}
      </Part>
      {rest.length > 0 && <Part id="waiting" title="Also asked"><ul className="grid gap-2">{rest.map((s) => <Row key={s.id} className="grid-cols-[1fr_auto] items-center"><Link href={`/profiles/${s.slug}`} className="font-semibold long-text">{s.name}</Link><span className="text-[15px] text-muted">{s.state === "sent" && s.seen ? "Seen, no answer yet" : WAITING[s.state]}</span></Row>)}</ul></Part>}
      {open && <BizForm action={answerAsk} submit="Close this request" sure="Tap again to close it" hidden={{ ask: a.id, what: "close" }} variant="ghost" after="done" />}
    </BizFrame>
  );
}
