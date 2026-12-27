import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { ActButton } from "@features/money";
import { longDate } from "@/lib/care-dates";
import { quoteCloseAction } from "../actions/quote-close-action";
import { agentsById, insuranceAgents } from "../data/agents";
import { coverChoices } from "../data/choices";
import { ownHorses } from "../data/own-horses";
import { myQuotes } from "../data/quotes";
import { nameOf, type Choice } from "../domain/policy";
import { FACT_KEYS, FACTS, QUOTE_STATUS, type Agent, type Quote } from "../domain/quote";
import { CoverFrame } from "./cover-frame";
import { CoverGate } from "./cover-gate";
import { amount, Fact, Own } from "./facts";
import { QuoteAnswerSheet } from "./quote-answer-form";
import { QuoteSheet } from "./quote-form";

function QuoteCard({ quote: q, agent, kinds }: { quote: Quote; agent: Agent | undefined; kinds: Choice[] }) {
  const kind = nameOf(kinds, q.kind);
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><h3 className="long-text min-w-0 text-[18px]">{kind}</h3><Badge tone={q.status === "answered" ? "ok" : q.status === "open" ? "warn" : "neutral"}>{QUOTE_STATUS[q.status]}</Badge></div>
      <dl className="grid gap-1 sm:grid-cols-2">
        <Fact label={q.mine ? "Sent to" : "Sent to your page"}>{agent && <Link href={`/p/${agent.slug}`} data-no-translate>{agent.name}</Link>}</Fact>
        <Fact label="Sent on">{longDate(q.sentOn)}</Fact>
        <Fact label="Cover wanted">{amount(q.coversCents)}</Fact>
        <Fact label="Reach them at">{!q.mine && <Own>{q.reach}</Own>}</Fact>
        {FACT_KEYS.map((k) => <Fact key={k} label={FACTS[k]}>{q.facts[k] && <Own>{q.facts[k]}</Own>}</Fact>)}
      </dl>
      {q.words && <p className="long-text whitespace-pre-line" data-no-translate>{q.words}</p>}
      {(q.answer || q.premiumCents !== null) && (
        <div className="rounded-[12px] border border-line bg-soft px-3 py-2">
          <p className="font-semibold">The agent&apos;s answer</p>
          {q.premiumCents !== null && <p><span>Premium for a year</span> {amount(q.premiumCents)}</p>}
          {q.answer && <p className="long-text whitespace-pre-line" data-no-translate>{q.answer}</p>}
        </div>
      )}
      {!q.mine && q.status === "open" && <div><QuoteAnswerSheet quoteId={q.id} /></div>}
      {q.mine && q.status !== "closed" && <div><ActButton action={quoteCloseAction} fields={{ id: q.id }} label="I'm done with this" sure="Tap again to close it" about={kind} /></div>}
    </li>
  );
}

async function Quotes() {
  const [{ failed, quotes }, agents, { kinds }, horses] = await Promise.all([myQuotes(), insuranceAgents(), coverChoices(), ownHorses()]);
  const pages = await agentsById(quotes.map((q) => q.agentPageId)), here = agents.filter((a) => a.onHere);
  const frame = (action: React.ReactNode, children: React.ReactNode) => <CoverFrame title="Insurance" sub="Ask an agent for a price. They answer you, and HorseGPT takes no part in the sale." tab="quotes" action={action}>{children}</CoverFrame>;
  if (failed) return frame(null, <ErrorState title="Your requests didn't load." body="It may be a weak signal. Reload the page to try again." />);
  const ask = here.length > 0 ? <QuoteSheet agents={here} kinds={kinds} horses={horses} /> : null;
  if (quotes.length === 0) {
    return frame(null, ask ? <EmptyState icon="shield" title="No requests yet" body="Pick an agent, tick what they may know about your horse, and send."><div className="text-left">{ask}</div></EmptyState>
      : <EmptyState icon="shield" title="No agents to ask yet" body="No insurance agent runs a page on HorseGPT yet. When one does, you can ask them here." />);
  }
  const groups = [{ title: "Sent to you", list: quotes.filter((q) => !q.mine) }, { title: "Your requests", list: quotes.filter((q) => q.mine) }];
  return frame(ask, groups.map((g) => g.list.length > 0 && (
    <section key={g.title} aria-label={g.title} className="grid gap-3"><h2 className="text-[19px]">{g.title}</h2><ul className="grid gap-3">{g.list.map((q) => <QuoteCard key={q.id} quote={q} agent={pages.get(q.agentPageId)} kinds={kinds} />)}</ul></section>
  )));
}

async function QuotesGate() {
  if (await readLiveFlag("insurance_quotes")) return <Quotes />;
  return <CoverFrame title="Insurance" back={{ href: "/insurance", label: "All policies" }}><EmptyState icon="clock" title="Quote requests are off right now" body="Your policies and claims still work." /></CoverFrame>;
}
export function QuotesPage() {
  return <CoverGate>{() => <QuotesGate />}</CoverGate>;
}
