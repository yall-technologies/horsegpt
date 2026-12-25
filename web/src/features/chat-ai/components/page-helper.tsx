"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AgentCard } from "./agent-card";
import { MarkdownAnswer } from "./markdown-answer";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { helpFor, canList } from "../domain/page-helper";
import { splitFollowUps } from "../domain/answer-format";

const BARE_3 = 3;
const BARE_20 = 20;
const BARE_4 = 4;
const BARE_12 = 12;
const BARE_2500 = 2500;
const BARE_3600_000 = 3600_000;
type Action = { label: string; href: string };
type Turn = { who: "me" | "ai" | "problem"; text: string; actions?: Action[]; retry?: string };
const AGENT = "/ai/do/";

// The small AI helper on every page: a round "Ask AI" button that opens a panel with what the AI can do on
// this page, a few things to try, and a box. Questions go to the same chat (same plan limits, same
// Undo / Confirm cards), tagged with the page so the AI knows where the member is. "Open in chat" carries on there.
// The shell mounts it in the top bar with key={path}, so each page starts a fresh helper. On phones the button
// sits in the top bar and the panel drops down from it, so it never covers bottom buttons (Quick log "Go", tab bar).
// What is on screen right now: title, headings and the start of the visible text of the main area.
function readPage() {
  const main = document.getElementById("main");
  const headings = Array.from(main?.querySelectorAll("h1, h2, h3") ?? []).map((h) => (h.textContent ?? "").trim()).filter(Boolean).slice(0, BARE_12).map((h) => h.slice(0, 200));
  const text = ((main as HTMLElement | null)?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, BARE_2500);
  return { title: (document.title || "").slice(0, 200), headings, text };
}

export function PageHelper() {
  const path = usePathname();
  const router = useRouter();
  const help = helpFor(path);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // 2.5: a message that failed to send (bad barn signal) is kept: back in the box, a "Send it again" tap, and sent by itself once the phone is back online.
  const waiting = useRef<string | null>(null);
  const ids = useId();
  const box = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns, busy]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  // 1.11: the helper is re-made on every page (key={path} in the app shell), so a conversation in it vanished as soon as he
  // moved to another page. Keep the last 3 hours of it in this tab and pick it back up when the helper is opened on the
  // next page (done on open, not in an effect, so the page renders once and the server and phone markup match).
  function openHelper() {
    if (!chatId) {
      try {
        const s = JSON.parse(sessionStorage.getItem("hg-helper-chat") ?? "null") as { id?: string; turns?: Turn[]; at?: number } | null;
        if (s?.id && s.at && Date.now() - s.at < BARE_3 * BARE_3600_000) { setChatId(s.id); setTurns(Array.isArray(s.turns) ? s.turns : []); }
      } catch { /* storage off: start fresh */ }
    }
    setOpen(true);
  }
  useEffect(() => {
    if (!chatId) return;
    try { sessionStorage.setItem("hg-helper-chat", JSON.stringify({ id: chatId, turns: turns.slice(-BARE_20), at: Date.now() })); } catch { /* storage full or off */ }
  }, [chatId, turns]);

  useEffect(() => {
    const back = () => { const q = waiting.current; if (q) { waiting.current = null; void send(q); } };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  });

  if (!help) return null;
  const list = canList(help);

  function failed(q: string, msg: string) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    if (offline) waiting.current = q;
    // Drop the bubble that never went, put the words back, and say plainly what happened.
    setTurns((t) => {
      const i = t.map((x) => x.who === "me" && x.text === q).lastIndexOf(true);
      const kept = i >= 0 ? [...t.slice(0, i), ...t.slice(i + 1)] : t;
      return [...kept, { who: "problem", text: offline ? "No signal. Your message is kept and sends by itself when you're back online." : msg, retry: q }];
    });
    setTyped((cur) => cur || q);
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setTyped("");
    setTurns((t) => [...t, { who: "me", text: q }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: chatId, message: q, page: path, pageContext: readPage() }),
      });
      const data = await res.json().catch(() => null) as { conversationId?: string; reply?: { content: string; actions?: Action[] }; error?: string } | null;
      if (data?.conversationId) setChatId(data.conversationId);
      if (!res.ok || !data?.reply) failed(q, data?.error ?? "That didn't go through. Your message is still in the box.");
      else {
        const actions = data.reply.actions ?? [];
        setTurns((t) => [...t, { who: "ai", text: data.reply!.content, actions }]);
        // The AI may have just saved something on this page (a calendar item, a head of stock...): reload the page's data under the panel.
        if (actions.some((a) => a.href.startsWith(AGENT))) router.refresh();
      }
    } catch {
      failed(q, "That didn't go through. Your message is still in the box.");
    } finally { setBusy(false); }
  }

  return (
    <>
      {!open && (
        <button type="button" onClick={openHelper} aria-haspopup="dialog" data-testid="page-helper-open"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-teal px-3.5 font-semibold text-white hover:bg-teal-dark md:fixed md:bottom-6 md:right-6 md:z-30 md:min-h-12 md:px-4 md:shadow-[var(--shadow-composer)]">
          <Image src="/logo-48.png" alt="" width={24} height={24} className="rounded-[6px]" />
          Ask AI
        </button>
      )}
      {open && (
        <section role="dialog" aria-modal="false" aria-labelledby={`${ids}-h`} data-testid="page-helper"
          className="fixed inset-x-2 top-[64px] z-40 flex max-h-[calc(var(--vv-h,100dvh)-150px)] flex-col rounded-[18px] border border-line bg-card shadow-[var(--shadow-composer)] md:inset-x-auto md:top-auto md:bottom-6 md:right-6 md:w-[400px] md:max-h-[640px]">
          <header className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <Image src="/logo-48.png" alt="" width={28} height={28} className="rounded-[8px]" />
            <h2 id={`${ids}-h`} className="min-w-0 flex-1 text-[16.5px] font-bold">AI on {help.label}</h2>
            {chatId && <Link href={`/chat/${chatId}`} className="text-[14px] font-semibold text-teal underline underline-offset-4">Open in chat</Link>}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full hover:bg-side">
              <Icon name="close" size={20} />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
            {turns.length === 0 && (
              <div className="grid gap-3 text-[15px]">
                {list.doNow.length > 0 && (
                  <div>
                    <p className="font-bold">I can do here</p>
                    <ul className="mt-1 grid gap-1">
                      {(showAll ? list.doNow : list.doNow.slice(0, BARE_4)).map((d) => (
                        <li key={d.words} className="flex items-start gap-2"><Icon name="check" size={18} className="mt-0.5 shrink-0 text-ok" />{d.words}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {(showAll || !list.doNow.length) && (
                  <div>
                    <p className="font-bold">I can answer here</p>
                    <ul className="mt-1 grid gap-1 text-muted">{list.ask.map((a) => <li key={a}>{a}</li>)}</ul>
                    {list.next.length > 0 && <>
                      <p className="mt-2 font-bold">Coming next</p>
                      <ul className="mt-1 grid gap-1 text-muted">{list.next.map((a) => <li key={a}>{a}</li>)}</ul>
                    </>}
                  </div>
                )}
                {!showAll && (list.doNow.length > BARE_4 || list.ask.length > 0) && list.doNow.length > 0 && (
                  <button type="button" onClick={() => setShowAll(true)} className="justify-self-start text-[14px] font-semibold text-teal underline underline-offset-4">
                    Everything I can do here
                  </button>
                )}
                <p className="text-[13.5px] text-muted">Private changes save with an Undo button. Anything that sends, posts, spends or deletes waits for your Confirm. I never touch payments, passwords or admin.</p>
                <div className="flex flex-wrap gap-2">
                  {help.tries.map((t) => (
                    <button key={t} type="button" onClick={() => send(t)} className="min-h-11 rounded-full border border-line bg-side px-3.5 text-left text-[14.5px] font-semibold hover:border-teal">{t}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-2.5">
              {turns.map((t, n) => t.who === "me" ? (
                <p key={n} data-no-translate className="justify-self-end rounded-[16px] bg-teal px-3.5 py-2 font-semibold text-white">{t.text}</p>
              ) : t.who === "problem" ? (
                <div key={n} role="alert" className="flex flex-wrap items-center gap-2 rounded-[12px] border border-error-line bg-error-soft px-3 py-2 text-[15px]">
                  <p className="min-w-0 flex-1">{t.text}</p>
                  {t.retry && n === turns.length - 1 && (
                    <button type="button" disabled={busy} onClick={() => { const q = t.retry!; waiting.current = null; setTurns((all) => all.slice(0, -1)); setTyped((cur) => (cur === q ? "" : cur)); void send(q); }}
                      className="min-h-11 rounded-[10px] border-[1.5px] border-line bg-card px-3 font-semibold hover:bg-soft">Send it again</button>
                  )}
                </div>
              ) : (
                <div key={n} className="grid gap-2 text-[15px]">
                  <MarkdownAnswer text={splitFollowUps(t.text).body} sources={[]} />
                  {/* The answer's suggested next questions, as taps (never shown as raw "<<follow-ups>>" text). */}
                  {n === turns.length - 1 && splitFollowUps(t.text).followUps.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {splitFollowUps(t.text).followUps.map((f) => (
                        <button key={f} type="button" disabled={busy} onClick={() => send(f)} className="min-h-11 rounded-full border border-line bg-side px-3.5 text-left text-[14.5px] font-semibold hover:border-teal">{f}</button>
                      ))}
                    </div>
                  )}
                  {(t.actions ?? []).filter((a) => a.href.startsWith(AGENT)).map((a) => <AgentCard key={a.href} id={a.href.slice(AGENT.length)} label={a.label} />)}
                  {(t.actions ?? []).filter((a) => !a.href.startsWith(AGENT)).slice(0, BARE_3).map((a) => (
                    <Link key={a.href} href={a.href} className="justify-self-start rounded-full border border-line px-3.5 py-2 text-[14.5px] font-semibold no-underline hover:border-teal">{a.label}</Link>
                  ))}
                </div>
              ))}
              {busy && <p className="text-[15px] text-muted">Working on it…</p>}
              <div ref={end} />
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(typed); }} className={cx("m-3 mt-0 flex items-center gap-2 rounded-[28px] border border-line bg-card py-1 pl-4 pr-1", busy && "opacity-70")}>
            <label htmlFor={`${ids}-q`} className="sr-only">Ask or tell the AI what to do on this page</label>
            <input id={`${ids}-q`} ref={box} value={typed} onChange={(e) => setTyped(e.target.value)}
              placeholder="Ask, or tell me what to do" className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
            <button type="submit" disabled={busy || !typed.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark disabled:opacity-50">
              <Icon name="send" size={20} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
