import { searchRules, excerpt } from "@/lib/data/rules";
import { checkedLabel, domainOf, type Link as Src } from "@/lib/rules/associations";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { Field, TextInput } from "@/components/care/fields";

export const chatHref = (q: string) => `/chat?q=${encodeURIComponent(q.slice(0, 300))}`;

// Link to an official page that opens in a new tab, with its domain and the date we checked it.
export function OutLink({ link, className }: { link: Src; className?: string }) {
  return (
    <span className={className}>
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-semibold long-text">{link.label}</a>
      <span className="text-[14px] text-muted"> · {domainOf(link.url)} · checked {checkedLabel(link.checked)}</span>
    </span>
  );
}

// Search box + results over the loaded rulebook passages (same search the chat uses).
export async function RuleSearch({ q, action, only, label = "Search the rules", askPrefix = "" }: {
  q: string; action: string; only?: { short: string; name: string }; label?: string; askPrefix?: string;
}) {
  const query = q.trim();
  const r = query.length >= 2 ? await searchRules(query, only?.short) : null;
  const ask = chatHref(`${askPrefix}${query}`);
  return (
    <section aria-labelledby="rule-search-h" className="grid gap-3">
      <h2 id="rule-search-h" className="text-[19px]">{label}</h2>
      <form method="get" action={action} role="search" className="flex flex-wrap items-end gap-2">
        <Field label={only ? `Search ${only.short} rules` : "Rule, drug or piece of tack"} htmlFor="rules-q" className="min-w-0 flex-1">
          <TextInput id="rules-q" name="q" defaultValue={query} autoComplete="off" minLength={2} maxLength={200}
            placeholder={only ? "e.g. knocked barrel, age, entry fee" : "e.g. knocked barrel penalty, bit rules, bute"} />
        </Field>
        <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Search</button>
      </form>
      {r === null ? null
        : r.state === "error" ? <ErrorState title="The rule search didn't answer" body="Nothing is lost. Try again in a minute, or ask in chat." />
        : r.rows.length === 0 ? (
          <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="rules-none">
            <p><strong>No loaded rulebook passages match &ldquo;{query}&rdquo;{only ? ` for ${only.short}` : ""}.</strong></p>
            <p className="text-muted">
              {r.state === "missing" ? "Rulebook search isn't switched on yet. " : "Only some rulebooks are loaded into HorseGPT so far. "}
              Chat can look it up on the web and in published results, with sources. Or open the official rulebook{only ? " above" : " below"}.
            </p>
            <div><ButtonLink href={ask} variant="primary" icon="chat">Ask in chat</ButtonLink></div>
          </div>
        ) : (
          <div className="grid gap-2">
            <p className="text-muted" role="status">{r.rows.length} passage{r.rows.length === 1 ? "" : "s"} from loaded rulebooks</p>
            <ul className="grid gap-2">
              {r.rows.map((p) => (
                <li key={p.chunk_id} className="grid gap-1.5 rounded-[14px] border border-line bg-card px-4 py-3">
                  {p.heading && <h3 className="text-[16px] long-text">{p.heading}</h3>}
                  <p className="long-text">{excerpt(p.body, query)}</p>
                  <p className="text-[14px] text-muted">
                    Source:{" "}
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="long-text">
                      {[p.publisher, p.title, p.year].filter(Boolean).join(", ")}
                    </a>
                  </p>
                  <a href={`/rules/passage/${p.chunk_id}`} className="tap-link justify-self-start text-[15px] font-semibold">Open this passage and add a note</a>
                </li>
              ))}
            </ul>
            <p><a href={ask} className="font-semibold">Ask in chat about &ldquo;{query}&rdquo;</a></p>
          </div>
        )}
    </section>
  );
}
