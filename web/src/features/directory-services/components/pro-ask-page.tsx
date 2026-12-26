import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { sendQuote } from "../actions/work-actions";
import { isId } from "../data/form";
import { bizPage } from "../data/pages";
import { bizTerms } from "../data/terms";
import { asksFor } from "../data/work";
import { QUOTE_STATE } from "../domain/words";
import { AskFacts } from "./ask-facts";
import { BizForm } from "./biz-form";
import { CountView } from "./count-view";
import { Fold, Part } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";
import { QuoteBuilder } from "./quote-builder";
import { QuoteBody } from "./quote-lines";

export async function ProAskPage({ params }: { params: Promise<{ id: string; ask: string }> }) {
  const { id, ask } = await params, b = await needBusiness(id);
  if (!isId(ask)) notFound();
  const [list, page, terms] = await Promise.all([asksFor(b.id, ask), bizPage(b.id), bizTerms()]);
  const a = list.rows[0];
  if (!a) notFound();
  const can = a.state_now === "open" && a.quote?.state !== "accepted" && a.mine?.state !== "passed";
  const builder = <BizForm action={sendQuote} submit={a.quote ? "Send the new price" : "Send this quote"} icon="send" hidden={{ page: b.id, ask: a.id }}><QuoteBuilder services={page?.services ?? []} replies={page?.replies ?? []} start={a.quote} /></BizForm>;
  return (
    <ProFrame b={b} tab="asks">
      <CountView page={b.id} ask={a.id} />
      <Part id="ask" title={a.what} sub={`From ${a.who}`} action={a.handle ? <ButtonLink href={`/members/${a.handle}`} size="sm" icon="envelope">Message them</ButtonLink> : undefined}><AskFacts a={a} terms={terms} /></Part>
      {a.job && <p className="notice">They said yes. <Link href={`/directory/pro/${b.id}/jobs`}>Go to the job</Link></p>}
      {a.quote && <Part id="mine" title="Your quote" sub={QUOTE_STATE[a.quote.state]}><QuoteBody q={a.quote} /></Part>}
      {can && (a.quote ? <Fold title="Change your price">{builder}</Fold> : <Part id="quote" title="Send a quote">{builder}</Part>)}
      {can && !a.quote && <BizForm action={sendQuote} submit="I can't take this one" hidden={{ page: b.id, ask: a.id, pass: "yes" }} variant="ghost" after="done" />}
      {!can && !a.job && <p className="text-muted">{a.mine?.state === "passed" ? "You said you can't take this one." : "This request is closed."}</p>}
    </ProFrame>
  );
}
