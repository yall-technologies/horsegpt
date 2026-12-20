import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { wikiSubject, type WikiFact } from "../services/wiki-subject";
import { KIND_LABEL, STATUS_WORDS, day, fieldLabel, host, isWikiKind } from "../domain/wiki-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { FactStatus, FactTrust } from "./wiki-trust";
import { CorrectForm, VoteButtons } from "./wiki-fact-actions";
import { correctAction } from "../actions/correct-action";
import { voteAction } from "../actions/vote-action";

const BARE_4 = 4;
const BARE_80 = 80;
const BARE_160 = 160;
type P = { kind: string; ref: string };

export async function wikiSubjectMetadata({ params }: { params: Promise<P> }): Promise<Metadata> {
  const { ref } = await params;
  return { title: `${safeDecode(ref).slice(0, BARE_80)} · Horse wiki` };
}

function safeDecode(s: string) {
  try { return decodeURIComponent(s); } catch { return s; }
}

// One horse, rider or event: every saved fact, grouped by what it says. The value that stands is first; other
// values sources gave stay below it. Each shows its source, the date it was true, when we last checked, how sure
// we are, its history, votes and "Suggest a correction".
export async function WikiSubjectPage({ params }: { params: Promise<P> }) {
  const { kind, ref: raw } = await params;
  if (!isWikiKind(kind)) notFound();
  const ref = safeDecode(raw).trim().slice(0, BARE_160);
  if (!ref) notFound();
  const page = await wikiSubject(kind, ref);
  const back = `/wiki/${kind}/${encodeURIComponent(ref)}`;
  const facts = page.data;
  const name = facts[0]?.subject ?? ref;
  const fields = [...new Set(facts.map((f) => f.field))];
  const checked = facts.map((f) => f.checked).sort().at(-1);
  const ours = facts.filter((f) => f.via === "producer").length;
  return (
    <div className="mx-auto grid max-w-[920px] gap-5">
      <p><Link href={`/wiki?kind=${kind}`} className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="book" size={18} />Horse wiki · {KIND_LABEL[kind].many}</Link></p>
      <PageHeader title={name}
        sub={facts.length ? <>{KIND_LABEL[kind].one} · {facts.length} {facts.length === 1 ? "fact" : "facts"}{ours ? `, ${ours} from our results database` : ""} · last checked {day(checked)}</> : KIND_LABEL[kind].one}
        action={<ButtonLink href={`/chat?q=${encodeURIComponent(`Tell me about ${name}`)}`} icon="chat" size="sm">Ask about {kind === "event" ? "it" : kind === "horse" ? "this horse" : "them"}</ButtonLink>} />

      {page.state !== "ok" ? (
        <ErrorState title={page.state === "missing" ? "The horse wiki isn't switched on yet" : "This page can't be read right now"} body="Nothing is lost. Try again in a minute." />
      ) : !facts.length ? (
        <EmptyState icon="book" title="Nothing saved about this yet" body="Ask the chat. What it finds is saved here with its source."
          action={{ label: "Ask the chat", href: `/chat?q=${encodeURIComponent(`Tell me about ${ref}`)}` }} />
      ) : (
        <ul className="grid gap-4">
          {fields.map((field) => {
            const all = facts.filter((f) => f.field === field);
            const best = all.find((f) => f.best) ?? all[0];
            if (!best) return null;
            const others = all.filter((f) => f.id !== best.id);
            return (
              <li key={field} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
                <FactBlock f={best} back={back} label={fieldLabel(field)} />
                {others.length > 0 && (
                  <div className="grid gap-3 border-t border-line pt-3">
                    <p className="font-semibold">Other {others.length === 1 ? "value a source gave" : "values sources gave"}</p>
                    {others.map((o) => <FactBlock key={o.id} f={o} back={back} other />)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FactBlock({ f, back, label, other }: { f: WikiFact; back: string; label?: string; other?: boolean }) {
  const openMine = f.suggestions.some((s) => s.mine && s.status === "open");
  return (
    <div className="grid gap-2">
      {label && <h2 className="text-[15px] font-semibold uppercase tracking-wide text-muted">{label}</h2>}
      <p className={other ? "text-[17px]" : "text-[21px] font-semibold leading-snug"}>
        {f.value}{f.unit ? ` ${f.unit}` : ""}
      </p>
      {f.replaces && <p className="text-[14.5px] text-muted">Corrected. It used to say: <s>{f.replaces.value}</s></p>}
      <div className="flex flex-wrap items-center gap-2">
        <FactTrust level={f.trust} />
        <FactStatus status={f.status} />
        {!f.fresh && <Badge tone="warn">May be out of date</Badge>}
        {f.sources_count > 1 && <Badge>{f.sources_count} sources agree</Badge>}
      </div>
      <p className="text-[15px] text-muted">
        {f.as_of ? <>True as of {day(f.as_of)} · </> : null}Checked {day(f.checked)}
        {f.via === "producer" ? " · from HorseGPT's results database" : f.via === "admin" ? " · set by a reviewer" : ""}
      </p>
      <SourceLine f={f} />
      {f.quote && <blockquote className="border-l-2 border-line pl-3 text-[15px] text-ink">“{f.quote}”</blockquote>}
      <VoteButtons fact={f.id} back={back} up={f.up} down={f.down} mine={f.my_vote} action={voteAction} />
      {f.suggestions.length > 0 && (
        <div className="grid gap-1.5 rounded-[12px] bg-soft px-3 py-2">
          <p className="font-semibold">Corrections sent</p>
          <ul className="grid gap-1.5">
            {f.suggestions.map((s, i) => (
              <li key={i} className="text-[15px]">
                {s.value ? <>Says it should be <strong>{s.value}</strong>. </> : null}{s.reason}
                {s.proof && <> · <a href={s.proof} target="_blank" rel="noopener noreferrer nofollow">proof ({host(s.proof)})</a></>}
                <span className="text-muted"> · {s.status === "open" ? "waiting for a reviewer" : s.status}{s.mine ? " · yours" : ""} · {day(s.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!openMine && <CorrectForm fact={f.id} back={back} current={f.value} action={correctAction} />}
      {f.history.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center text-[15px] font-semibold">History ({f.history.length})</summary>
          <ul className="mt-1 grid gap-1 text-[14.5px]">
            {f.history.map((h, i) => (
              <li key={i}>
                <span className="text-muted">{day(h.at)}:</span>{" "}
                {h.action === "insert" ? <>Saved as “{h.new_value}”</> : h.old_value != null ? <>Changed from “{h.old_value}” to “{h.new_value}”</>
                  : <>{STATUS_WORDS[h.old_status ?? ""] ?? h.old_status} → {STATUS_WORDS[h.new_status ?? ""] ?? h.new_status}</>}
                {h.why ? <span className="text-muted"> · {h.why}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SourceLine({ f }: { f: WikiFact }) {
  const links: { href: string; label: string; ext: boolean }[] = [];
  if (f.source) links.push({ href: f.source.url, label: f.source.title || f.source.site || host(f.source.url), ext: true });
  if (f.app_path) links.push({ href: f.app_path, label: "Our results page", ext: false });
  for (const o of f.other_sources.slice(0, BARE_4)) links.push({ href: o.url, label: o.title || o.site || host(o.url), ext: true });
  if (!links.length) return <p className="text-[15px] text-muted">Source: HorseGPT reviewer</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
      <span className="text-muted">Source:</span>
      {links.map((l) => l.ext ? (
        <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-1 font-semibold">
          <Icon name="link" size={16} />{l.label.slice(0, BARE_80)} <span className="font-normal text-muted">({host(l.href)})</span>
        </a>
      ) : (
        <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="database" size={16} />{l.label}</Link>
      ))}
    </p>
  );
}
