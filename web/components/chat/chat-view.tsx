"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { TopBar } from "@/components/shell/top-bar";
import { useDismiss } from "@/components/shell/use-dismiss";
import { deleteChat } from "@/app/(app)/chat/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { ButtonLink } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { SourceList, type Source } from "@/components/ui/source";
import { cx } from "@/components/ui/cx";
import { citedIds, splitFollowUps } from "@/lib/answer-format";
import { answerLabel, tidySources } from "./answer-sources";
import { renameChat, type RenameState } from "@/app/(app)/chat/actions";
import { Composer, type ComposerSwitches, type ModelChoice } from "./composer";
import { UploadSession, type SessionReady } from "@/components/uploads/upload-session";
import type { ReviewState } from "@/components/uploads/upload-review";
import { AddsBar, AddsPanel } from "@/components/uploads/adds-panel";
import { ReviewProgress } from "@/components/uploads/progress";
import { ListenButton } from "@/components/learn/listen-button";
import { MarkdownAnswer } from "./markdown-answer";
import { AgentCard } from "@/components/agent/agent-card";

const AGENT = "/ai/do/";
import { useT } from "@/lib/i18n/client";

export type Action = { label: string; href: string };
// upload: files the member added in this visit (kept on the phone until read; the review is saved on the upload).
export type Msg = { role: "user" | "assistant"; content: string; citations?: Source[]; actions?: Action[]; model?: string | null; modelLabel?: string | null; stopped?: boolean; upload?: { key: string; files: File[]; note: string | null } };

const TOOL_STATUS: Record<string, string> = {
  saved_facts: "Checking HorseGPT's saved research",
  web_search: "Searching the web",
  search_horses: "Looking up the horse registry",
  horse_pedigree: "Reading the pedigree",
  horse_foals: "Finding foals",
  search_member_pages: "Searching member pages",
  search_rules_and_results: "Checking rulebooks and results",
};

type Live = { text: string; sources: Source[]; status: string | null };

export function ChatView({ conversationId, title, initial, deepAvailable, draft, switches, paused }: {
  conversationId: string | null; title?: string; initial: Msg[]; deepAvailable: boolean;
  switches?: ComposerSwitches; paused?: boolean;
  /** Text to start the box with, for example an area helper's context ("/chat?q=..."). */
  draft?: string;
}) {
  const router = useRouter();
  const t = useT();
  const openAttach = useSearchParams().get("attach") === "1";
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [review, setReview] = useState<(SessionReady & { state: ReviewState | null }) | null>(null);
  const saveRef = useRef<(() => void) | null>(null);
  const onReady = useCallback((r: SessionReady) => setReview({ ...r, state: null }), []);
  const onReviewState = useCallback((st: ReviewState) => setReview((r) => (r ? { ...r, state: st } : r)), []);
  const [convId, setConvId] = useState(conversationId);
  const [text, setText] = useState(draft ?? "");
  const [model, setModel] = useState<ModelChoice>("fast");
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState<{ msg: string; question: string } | null>(null);
  const stopper = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const idRef = useRef<string | null>(conversationId);
  const busy = live !== null;

  // Only the message list may scroll. When a phone keyboard opens or closes the browser can slide the whole page
  // up (leaving a blank strip under the composer): follow the visible area's height and put the page back at the top.
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const fit = () => {
      if (vv && vv.height < window.innerHeight - 1) root.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
      else root.style.removeProperty("--app-h");
      const top = document.scrollingElement;
      if (top && top.scrollTop !== 0) top.scrollTo(0, 0);
    };
    fit();
    window.addEventListener("scroll", fit);
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    return () => {
      window.removeEventListener("scroll", fit);
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      root.style.removeProperty("--app-h");
    };
  }, []);

  // Keep the newest words in view while the answer streams, unless the member scrolled up to read.
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, live, error]);

  const send = useCallback(async (question: string) => {
    const q = question.trim();
    if (!q || stopper.current) return;
    setError(null);
    setText("");
    stick.current = true;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setLive({ text: "", sources: [], status: null });
    const ctrl = new AbortController();
    stopper.current = ctrl;
    let id = convId;
    let saved = false;
    let shown: Live = { text: "", sources: [], status: null };
    let kept = ""; // the last words that were on screen, so Stop never loses them
    const show = (next: Partial<Live>) => { shown = { ...shown, ...next }; if (shown.text.trim()) kept = shown.text; setLive(shown); };
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId, message: q, model, stream: true }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong. Send it again.");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "meta") { id = ev.conversationId; idRef.current = id; setConvId(ev.conversationId); }
          else if (ev.type === "step") show({ text: "" });
          else if (ev.type === "text") show({ text: shown.text + ev.text, status: null });
          else if (ev.type === "tool") show({ status: TOOL_STATUS[ev.name] ?? "Looking that up" });
          else if (ev.type === "sources") show({ sources: ev.citations });
          else if (ev.type === "stopped") { finished = saved = true; setMessages((m) => [...m, { ...ev.reply, stopped: true }]); }
          else if (ev.type === "done") { finished = saved = true; setMessages((m) => [...m, ev.reply]); }
          else if (ev.type === "error") throw new Error(ev.error);
        }
      }
      if (!finished) throw new Error("The answer was cut off. Send it again.");
    } catch (e) {
      if (ctrl.signal.aborted) {
        saved = true;
        // Keep what was already written, with a plain "Stopped" note under it (the server may swap in its saved copy).
        setMessages((m) => [...m, { role: "assistant", content: splitFollowUps(kept).body, citations: shown.sources, stopped: true }]);
      } else {
        setError({ msg: navigator.onLine ? (e as Error).message : "No signal. Your question wasn't sent. Send it again when you're back online.", question: q });
        setText((t) => t || q);
      }
    } finally {
      stopper.current = null;
      setLive(null);
      // A new chat gets its own address once its answer is saved; the sidebar list refreshes too.
      // After an error the screen stays as it is, so the question can be sent again.
      if (saved && id) {
        if (id !== conversationId) window.history.replaceState(null, "", `/chat/${id}`);
        router.refresh();
      }
    }
  }, [convId, conversationId, model, router]);

  const stop = () => {
    stopper.current?.abort();
    // Tell the server to stop too, so a refresh shows the same partial answer. Fire and forget.
    fetch("/api/chat/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: idRef.current }), keepalive: true }).catch(() => {});
  };
  const sendFiles = () => {
    const note = text.trim() || null;
    setMessages((m) => [...m, { role: "user", content: note ?? "", upload: { key: crypto.randomUUID(), files, note } }]);
    setFiles([]);
    setText("");
    setReview(null);
    stick.current = true;
  };
  const reviewing = review && review.state && !review.state.done ? review : null;
  const showAdds = review && !review.state?.saved && review.proposal.steps.length ? review : null;
  const empty = messages.length === 0 && !busy;
  const lastAssistant = messages.findLastIndex((m) => m.role === "assistant");

  const composer = (
    <Composer value={text} onChange={setText} onSend={() => (files.length ? sendFiles() : send(text))} onStop={stop} busy={busy}
      model={model} onModel={setModel} deepAvailable={deepAvailable} autoFocus big={empty}
      files={files} onFiles={setFiles} openAttach={openAttach} switches={switches} disabledNote={paused ? t("chat.aiStopped") : null} placeholder={reviewing && !files.length ? "Or tell me what's wrong" : undefined} />
  );

  return (
    <>
      <TopBar title={title ?? (review ? `${review.proposal.subject || "Your files"}` : t("shell.newChat"))} phoneTitle="HorseGPT">
        {reviewing ? (
          <>
            <ReviewProgress answered={reviewing.state!.answered} total={reviewing.state!.total} />
            <Link href="/uploads" className="ml-1 hidden min-h-11 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold text-ink no-underline hover:bg-soft md:inline-flex">Save later</Link>
            <Link href="/uploads" aria-label="Save later and close" className="grid h-12 w-12 place-items-center rounded-[10px] text-ink no-underline hover:bg-soft md:hidden">
              <Icon name="close" size={24} />
            </Link>
          </>
        ) : (
          <>
            <Link href="/chat" aria-label={t("shell.newChat")} className="grid h-12 w-12 place-items-center rounded-[10px] text-ink no-underline hover:bg-soft md:hidden">
              <Icon name="newChat" size={24} />
            </Link>
            {convId && <ChatOptions id={convId} title={title ?? t("shell.newChat")} />}
          </>
        )}
      </TopBar>

      {empty ? (
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 md:justify-center md:px-6 md:pb-24">
          <div className="flex flex-1 items-center justify-center md:mb-8 md:flex-none">
            <h1 className="text-center text-[26px] md:text-[30px]">{t("chat.ask")}</h1>
          </div>
          <div className="mx-auto w-full max-w-[768px]">
            {error && <ChatError error={error} onRetry={() => send(error.question)} />}
            {composer}
            <p className="mt-2 hidden text-center text-[13px] text-muted md:block">{t("chat.canBeWrong")}</p>
          </div>
        </div>
      ) : (
        <>
          <h1 className="sr-only">{title ?? t("shell.newChat")}</h1>
          {showAdds && <AddsBar proposal={showAdds.proposal} />}
          <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto"
            onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
            <ol aria-label="Conversation" className="mx-auto max-w-[768px] px-4 pb-8 pt-1 md:px-6 md:pt-2">
              {messages.map((m, i) => m.upload
                ? <UploadSession key={m.upload.key} files={m.upload.files} note={m.upload.note} onReady={onReady} onState={onReviewState} saveRef={saveRef} />
                : m.role === "user"
                ? <UserBubble key={i} text={m.content} />
                : <Answer key={i} msg={m} last={i === lastAssistant && !busy}
                    onAsk={send} onRetry={i === lastAssistant ? () => { const q = [...messages.slice(0, i)].reverse().find((x) => x.role === "user" && !x.upload); if (q) send(q.content); } : undefined} />)}
              {live && <LiveAnswer live={live} />}
            </ol>
            {error && <div className="mx-auto max-w-[768px] px-4 md:px-6"><ChatError error={error} onRetry={() => send(error.question)} /></div>}
          </div>
          <div className="shrink-0 px-2.5 pb-3 pt-1.5 md:px-6 md:pb-[18px] md:pt-2">
            <div className="mx-auto max-w-[768px]">
              {composer}
              <p className="mt-2 hidden text-center text-[13px] text-muted md:block">{t("chat.canBeWrong")}</p>
            </div>
          </div>
          </div>
          {showAdds && (
            <aside aria-label="What this adds" tabIndex={0} className="hidden w-[380px] shrink-0 overflow-y-auto border-l border-line bg-side px-6 py-6 lg:block">
              <AddsPanel proposal={showAdds.proposal} footer={showAdds.state?.done ? (
                <button type="button" onClick={() => saveRef.current?.()}
                  className="mt-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-teal px-5 font-semibold text-white hover:bg-teal-dark">
                  <Icon name="check" />Save to {showAdds.proposal.subject || "your records"}&apos;s page
                </button>
              ) : (
                <p className="mt-2 text-[15px] text-muted">Answer the {showAdds.state ? showAdds.state.total - showAdds.state.answered : showAdds.proposal.steps.length} checks to save.</p>
              )} />
            </aside>
          )}
          </div>
        </>
      )}
    </>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <li className="mb-6 mt-5 flex justify-end">
      <h2 className="sr-only">You said:</h2>
      <p className="max-w-[88%] whitespace-pre-wrap rounded-[22px] bg-soft px-[18px] py-3 text-[16.5px] long-text md:max-w-[80%]">{text}</p>
    </li>
  );
}

function Logo() {
  return <Image src="/logo-96.png" alt="" width={30} height={30} className="mt-0.5 hidden h-[30px] w-[30px] shrink-0 rounded-[8px] md:block" />;
}

function Answer({ msg, last, onAsk, onRetry }: { msg: Msg; last: boolean; onAsk: (q: string) => void; onRetry?: () => void }) {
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
            {(() => { const links = msg.actions!.filter((a) => !a.href.startsWith(AGENT)); return links.map((a) => <ButtonLink key={a.href} href={a.href} variant={links.length === 1 ? "primary" : "secondary"} size="sm" icon="chevronRight" className="min-h-12">{a.label}</ButtonLink>); })()}
          </div>
        )}
        <div className="mt-1 flex gap-0.5 text-muted">
          <button type="button" aria-label={copied ? t("chat.copied") : t("chat.copy")} title={t("chat.copy")}
            onClick={async () => { await navigator.clipboard?.writeText(body).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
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
          {answerLabel(msg) && <span className="ml-auto self-center pr-1 text-[13px]" data-testid="answer-model">{answerLabel(msg)}</span>}
        </div>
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

function LiveAnswer({ live }: { live: Live }) {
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

function ChatError({ error, onRetry }: { error: { msg: string }; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-3 mt-2 flex flex-wrap items-center gap-3 rounded-[14px] border border-error-line bg-error-soft px-4 py-3">
      <Icon name="alert" className="text-error" />
      <p className="min-w-0 flex-1 font-semibold">{error.msg}</p>
      <button type="button" onClick={onRetry} className="min-h-11 rounded-[10px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold hover:bg-soft">Send it again</button>
    </div>
  );
}

// Laptop "…" menu in the top bar for the open chat: rename, copy the link, delete.
function ChatOptions({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => { setOpen(false); setRenaming(false); }, []);
  useDismiss(box, open, close);
  const copy = async () => {
    // Chats are private to their owner, so this link opens the chat only for the person who is signed in as its owner.
    try { await navigator.clipboard.writeText(`${window.location.origin}/chat/${id}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };
  return (
    <div ref={box} className="relative hidden md:block">
      <button type="button" aria-label="Chat options" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-[10px] text-muted hover:bg-soft hover:text-ink">
        <Icon name="more" size={22} />
      </button>
      {open && (
        <div role="menu" aria-label="Chat options" className="absolute right-0 top-full z-30 mt-1 w-64 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {renaming ? <RenameForm id={id} title={title} done={close} /> : (
            <>
              <button role="menuitem" type="button" onClick={() => setRenaming(true)}
                className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
                <Icon name="pencil" className="text-muted" />Rename
              </button>
              <button role="menuitem" type="button" onClick={copy} title="Only you can open this link"
                className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
                <Icon name={copied ? "check" : "copy"} className="text-muted" />{copied ? "Link copied" : "Copy link"}
              </button>
              <form action={deleteChat}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="current" value="1" />
                <ConfirmButton role="menuitem" label="Delete this chat" confirmLabel="Tap again to delete"
                  className="flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[15px] font-semibold text-error hover:bg-error-soft" />
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function RenameForm({ id, title, done }: { id: string; title: string; done: () => void }) {
  const [state, action, pending] = useActionState<RenameState, FormData>(renameChat, {});
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.select(); }, []);
  useEffect(() => { if (state.ok) done(); }, [state.ok, done]);
  return (
    <form action={action} className="grid gap-1 p-1">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="rename-open-chat" className="sr-only">New name for this chat</label>
      <input ref={input} id="rename-open-chat" name="title" defaultValue={title} maxLength={120} required
        onKeyDown={(e) => { if (e.key === "Escape") done(); }}
        className="min-h-11 w-full rounded-[10px] border-[1.5px] border-teal bg-card px-3 text-[15px]" />
      <div className="flex gap-1">
        <button className="min-h-11 rounded-[10px] bg-teal px-4 text-[14px] font-semibold text-white" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={done} className="min-h-11 rounded-[10px] px-4 text-[14px] font-semibold hover:bg-soft">Cancel</button>
      </div>
      {state.error && <p role="alert" className="text-[14px] font-semibold text-error">{state.error}</p>}
    </form>
  );
}
