"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { TopBar } from "@core/ui/top-bar";
import { Icon } from "@core/ui/icons";
import { type Source } from "@core/ui/source";
import { splitFollowUps } from "../domain/answer-format";
import { Composer, type ComposerSwitches, type ModelChoice } from "./composer";
import type { PresetLabels } from "@core/ai/model-route";
import { UploadSession, type SessionReady } from "@features/uploads-documents";
import type { ReviewState } from "@features/uploads-documents";
import { AddsBar, AddsPanel } from "@features/uploads-documents";
import { ReviewProgress } from "@features/uploads-documents";
import { useT } from "@core/i18n/client";
import { UserBubble, Answer, LiveAnswer, ChatError } from "./chat-answer";
import { ChatOptions, RenameForm } from "./chat-options";
import type { Msg, Live } from "../domain/chat-message";
import { VoiceModeBar } from "./voice-mode";
import { BackupPill } from "./backup-pill";
import { TierConfirmCard } from "./tier-confirm-card";
const BARE_80 = 80;
export type { Msg };

// upload: files the member added in this visit (kept on the phone until read; the review is saved on the upload).

const TOOL_STATUS: Record<string, string> = {
  saved_facts: "Checking HorseGPT's saved research",
  web_search: "Searching the web",
  search_horses: "Looking up the horse registry",
  horse_pedigree: "Reading the pedigree",
  horse_foals: "Finding foals",
  horse_timeline: "Reading the horse's story",
  explain_pedigree: "Reading the pedigree",
  search_member_pages: "Searching member pages",
  check_answer: "Checking the answer against its sources",
  search_rules_and_results: "Checking rulebooks and results",
};


export function ChatView({ conversationId, title, initial, labels, draft, switches, paused, maxChars }: {
  conversationId: string | null; title?: string; initial: Msg[]; labels: PresetLabels;
  switches?: ComposerSwitches; paused?: string | null; maxChars: number;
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
  const [backup, setBackup] = useState(false);
  const [confirmHref, setConfirmHref] = useState<string | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const pendingAsk = useRef("");
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState<{ msg: string; question: string } | null>(null);
  const stopper = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const idRef = useRef<string | null>(conversationId);
  const busy = live !== null;

  // Phone keyboard: the whole-app KeyboardFit (root layout) keeps this screen inside the visible part.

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
          else if (ev.type === "navigate") {
            if (ev.confirm) { pendingAsk.current = q; setConfirmHref("pending"); }
            else if (ev.href) window.location.assign(ev.href);
            if (ev.undoId) setUndoId(ev.undoId);
          }
          else if (ev.type === "done") {
            finished = saved = true;
            setBackup(Boolean(ev.backup));
            if (ev.reply?.undoId) setUndoId(ev.reply.undoId);
            setMessages((m) => [...m, ev.reply]);
          }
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
  // A new chat moves to its own page once it is saved, and a menu opened before that would close by itself. After an error it stays.
  const menuId = conversationId ?? (error ? convId : null);
  const lastAssistant = messages.findLastIndex((m) => m.role === "assistant");

  const composer = (
    <Composer value={text} onChange={setText} onSend={() => (files.length ? sendFiles() : send(text))} onStop={stop} busy={busy}
      model={model} onModel={setModel} labels={labels} autoFocus big={empty}
      files={files} onFiles={setFiles} openAttach={openAttach} switches={switches} maxChars={maxChars} disabledNote={paused ?? null} placeholder={reviewing && !files.length ? "Or tell me what's wrong" : undefined} />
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
            {menuId && <ChatOptions id={menuId} title={title ?? t("shell.newChat")} />}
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
            onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < BARE_80; }}>
            <ol aria-label="Conversation" className="mx-auto max-w-[768px] px-4 pb-8 pt-1 md:px-6 md:pt-2">
              {messages.map((m, i) => m.upload
                ? <UploadSession key={m.upload.key} files={m.upload.files} note={m.upload.note} onReady={onReady} onState={onReviewState} saveRef={saveRef} />
                : m.role === "user"
                ? <UserBubble key={i} text={m.content} />
                : <Answer key={i} msg={m} chat={convId} last={i === lastAssistant && !busy}
                    onAsk={send} onRetry={i === lastAssistant ? () => { const q = [...messages.slice(0, i)].reverse().find((x) => x.role === "user" && !x.upload); if (q) send(q.content); } : undefined} />)}
              {live && <LiveAnswer live={live} />}
            </ol>
            {error && <div className="mx-auto max-w-[768px] px-4 md:px-6"><ChatError error={error} onRetry={() => send(error.question)} /></div>}
          </div>
          <div className="shrink-0 px-2.5 pb-3 pt-1.5 md:px-6 md:pb-[18px] md:pt-2">
            <div className="mx-auto max-w-[768px]">
              <BackupPill show={backup} />
              {confirmHref && <TierConfirmCard title="Confirm this action" onConfirm={() => {
                const said = pendingAsk.current;
                setConfirmHref(null);
                void fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: convId, message: said, model, stream: false, confirmHotPath: true }) })
                  .then((r) => r.json()).then((data) => { if (data.href) window.location.assign(data.href); });
              }} onCancel={() => setConfirmHref(null)} />}
              {undoId && <button type="button" className="mb-2 min-h-12 rounded-[12px] border border-line px-4" onClick={() => {
                void fetch("/api/chat/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: undoId }) }).then(() => setUndoId(null));
              }}>Undo</button>}
              {!paused && <VoiceModeBar reply={messages.filter((m) => m.role === "assistant").at(-1)?.content} onTranscript={(said) => setText(said)} />}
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
