"use client";

import Image from "next/image";
import { useState } from "react";
import { ButtonLink } from "@core/ui/button";
import { Chip } from "@core/ui/chip";
import { Icon } from "@core/ui/icons";
import { SourceList } from "@core/ui/source";
import { cx } from "@core/ui/cx";
import { citedIds, splitFollowUps } from "../domain/answer-format";
import { answerLabel, tidySources } from "../domain/answer-sources";
import { ListenButton } from "@/components/learn/listen-button";
import { MarkdownAnswer } from "./markdown-answer";
import { AnswerRating } from "./answer-rating";
import { AgentCard } from "./agent-card";
import { useT } from "@core/i18n/client";
import type { Msg, Live } from "../domain/chat-message";

const BARE_2000 = 2000;
const AGENT = "/ai/do/";

export function UserBubble({ text }: { text: string }) {
  return (
    <li className="mb-6 mt-5 flex justify-end">
      <h2 className="sr-only">You said:</h2>
      <p className="max-w-[88%] whitespace-pre-wrap rounded-[22px] bg-soft px-[18px] py-3 text-[16.5px] long-text md:max-w-[80%]">{text}</p>
    </li>
  );
}

export function Logo() {
  return <Image src="/logo-96.png" alt="" width={30} height={30} className="mt-0.5 hidden h-[30px] w-[30px] shrink-0 rounded-[8px] md:block" />;
}

export function Answer({ msg, chat, last, onAsk, onRetry }: { msg: Msg; chat: string | null; last: boolean; onAsk: (q: string) => void; onRetry?: () => void }) {
  const { body: rawBody, followUps } = splitFollowUps(msg.content);
  const { text: body, sources } = tidySources(rawBody, msg.citations ?? []);
  const [showSources, setShowSources] = useState(true);
  const [copied, setCopied] = useState(false);
  const t = useT();
  const web = sources.some((s) => /^https?:/.test(s.href));
  // Horse wiki: every web source came from HorseGPT's saved research (labels end "(saved <date>)").
  const fromSaved = web && sources.filter((s) => /^https?:/.test(s.href)).every((s) => /\(saved \d{4}-\d{2}-\d{2}\)$/.test(s.label));
  return (
    <li className="mb-2 flex gap-3.5">
      <Logo />
      <div className="min-w-0 flex-1">
        <h2 className="sr-only">HorseGPT said:</h2>
        {sources.length > 0 && (
          <button type="button" onClick={() => setShowSources((v) => !v)} aria-expanded={showSources}
            className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-[10px] text-[15px] text-muted hover:text-ink">
            <Icon name={web ? "globe" : "search"} size={18} />
            {fromSaved ? t("chat.savedResearch") : web ? t("chat.searchedWeb") : t("chat.checkedRecords")} · {sources.length} {sources.length === 1 ? t("chat.source") : t("chat.sources")}
            <Icon name="chevronDown" size={16} className={cx("transition-transform", !showSources && "-rotate-90")} />
          </button>
        )}
        <MarkdownAnswer text={body} sources={sources} />
        {showSources && <div className="mt-3.5"><SourceList sources={sources} /></div>}
        {msg.stopped && (
          <p role="status" className="mt-2 inline-flex items-center gap-2 rounded-full bg-soft px-3 py-1 text-[14px] font-semibold text-muted">
            <Icon name="stop" size={12} />Stopped
          </p>
        )}
        {/* "Do it for me" cards: what the AI did (Undo) or wants to do (Confirm / Cancel). */}
        {msg.actions?.some((a) => a.href.startsWith(AGENT)) && (
          <div className="mt-3 grid gap-2">
            {msg.actions!.filter((a) => a.href.startsWith(AGENT)).map((a) => <AgentCard key={a.href} id={a.href.slice(AGENT.length)} label={a.label} />)}
          </div>
        )}
        {msg.actions?.some((a) => !a.href.startsWith(AGENT)) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {(() => { const links = msg.actions!.filter((a) => !a.href.startsWith(AGENT)); return links.map((a) => <ButtonLink key={a.href} href={a.href} variant={links.length === 1 ? "primary" : "secondary"} size="sm" icon="chevronRight" className="min-h-12 max-w-full whitespace-normal! py-2 text-left [&>svg]:shrink-0">{a.label}</ButtonLink>); })()}
          </div>
        )}
        <AnswerRating answer={{ chat: chat ?? "", id: msg.id, content: msg.content }} given={msg.rating}>
          {(thumbs, panel) => <>
          <div className="mt-1 flex gap-0.5 text-muted">
            <button type="button" aria-label={copied ? t("chat.copied") : t("chat.copy")} title={t("chat.copy")}
              onClick={async () => { await navigator.clipboard?.writeText(body).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), BARE_2000); }}
              className="grid h-11 w-11 place-items-center rounded-[10px] hover:bg-soft hover:text-ink">
              <Icon name={copied ? "check" : "copy"} />
            </button>
            <ListenButton text={body} size="sm" what="this answer" />
            {onRetry && (
              <button type="button" aria-label={t("chat.askAgain")} title={t("chat.askAgain")} onClick={onRetry}
                className="grid h-11 w-11 place-items-center rounded-[10px] hover:bg-soft hover:text-ink">
                <Icon name="retry" />
              </button>
            )}
            <span className="sr-only" aria-live="polite">{copied ? "Answer copied." : ""}</span>
            {thumbs}
            {answerLabel(msg) && <span className="ml-auto self-center pr-1 text-[13px]" data-testid="answer-model">{answerLabel(msg)}</span>}
          </div>
            {panel}
          </>}
        </AnswerRating>
        {last && followUps.length > 0 && (
          <div className="mt-2">
            <h3 className="sr-only">Ask next</h3>
            <ul className="flex flex-wrap gap-2">
              {followUps.map((q) => <li key={q}><Chip size="suggest" onClick={() => onAsk(q)}>{q}</Chip></li>)}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

export function LiveAnswer({ live }: { live: Live }) {
  const { body: rawBody } = splitFollowUps(live.text);
  const { text: body, sources } = tidySources(rawBody, live.sources);
  const ids = citedIds(body);
  return (
    <li className="mb-2 flex gap-3.5" aria-busy="true">
      <Logo />
      <div className="min-w-0 flex-1">
        <h2 className="sr-only">HorseGPT is answering:</h2>
        {(live.status || !body) && (
          <p role="status" className="mb-2 inline-flex min-h-11 items-center gap-2 text-[15px] text-muted">
            <Icon name={live.status === "Searching the web" ? "globe" : "search"} size={18} />
            {live.status ?? "Thinking"}
            <span aria-hidden="true" className="inline-flex gap-1">
              {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${d * 200}ms` }} />)}
            </span>
          </p>
        )}
        {body && <MarkdownAnswer text={body} sources={sources.filter((s) => ids.has(s.id))} />}
      </div>
    </li>
  );
}

export function ChatError({ error, onRetry }: { error: { msg: string }; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-3 mt-2 flex flex-wrap items-center gap-3 rounded-[14px] border border-error-line bg-error-soft px-4 py-3">
      <Icon name="alert" className="text-error" />
      <p className="min-w-0 flex-1 font-semibold">{error.msg}</p>
      <button type="button" onClick={onRetry} className="min-h-11 rounded-[10px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold hover:bg-soft">Send it again</button>
    </div>
  );
}
