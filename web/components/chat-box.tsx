"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type Citation = { id: number; label: string; href: string };
export type Action = { label: string; href: string };
export type Msg = { role: "user" | "assistant"; content: string; citations?: Citation[]; actions?: Action[] };

const STARTERS = [
  "Who are the sire and dam of Guns R For Thunder?",
  "Show me farms in Texas",
  "How do I invite a friend?",
];

function WithSources({ text, citations }: { text: string; citations: Citation[] }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = /^\[(\d+)\]$/.exec(p);
        const c = m && citations.find((x) => x.id === Number(m[1]));
        return c ? (
          <sup key={i}><Link href={c.href} aria-label={`Source ${c.id}: ${c.label}`} className="font-semibold">[{c.id}]</Link></sup>
        ) : <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function ChatBox({ conversationId, initial }: { conversationId: string | null; initial: Msg[] }) {
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [convId, setConvId] = useState(conversationId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setError(null);
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: q }]);
    setText("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId, message: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.conversationId && data.conversationId !== convId) setConvId(data.conversationId);
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Send it again.");
      setMessages((m) => [...m, data.reply]);
      // Move to the chat's own address only after a good answer, so a failed first try keeps the typed text.
      if (data.conversationId && data.conversationId !== conversationId) {
        window.history.replaceState(null, "", `/chat/${data.conversationId}`);
        router.refresh();
      }
    } catch (e) {
      setError(navigator.onLine ? (e as Error).message : "No signal. Your question wasn't sent. Send it again when you're back online.");
      setText(q);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="grid gap-4">
      <ol className="grid gap-3" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && (
          <li className="panel p-4 grid gap-3">
            <p className="font-semibold">Ask about a horse, a pedigree, or members’ farms and events.</p>
            <p className="text-muted">Answers about specific horses come from the registry and link to the record.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" className="btn btn-secondary text-left" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </li>
        )}
        {messages.map((m, i) => (
          <li key={i} className={m.role === "user" ? "justify-self-end max-w-[90%]" : "max-w-full"}>
            <div className={`rounded-xl p-3 long-text whitespace-pre-wrap ${m.role === "user" ? "bg-teal-soft" : "panel"}`}>
              <span className="sr-only">{m.role === "user" ? "You said:" : "HorseGPT said:"}</span>
              {m.role === "assistant" ? <WithSources text={m.content} citations={m.citations ?? []} /> : m.content}
            </div>
            {m.role === "assistant" && (m.citations?.length ?? 0) > 0 && (
              <div className="mt-2 text-sm">
                <p className="font-semibold">Sources</p>
                <ol className="grid gap-1">
                  {m.citations!.map((c) => (
                    <li key={c.id}><Link href={c.href} className="inline-flex min-h-11 items-center">[{c.id}] {c.label}</Link></li>
                  ))}
                </ol>
              </div>
            )}
            {m.role === "assistant" && (m.actions?.length ?? 0) > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.actions!.map((a) => <Link key={a.href} href={a.href} className="btn btn-primary">{a.label}</Link>)}
              </div>
            )}
          </li>
        ))}
        {busy && <li role="status" className="text-muted">HorseGPT is looking that up…</li>}
      </ol>
      {error && <p role="alert" className="error-box">{error}</p>}
      <form
        className="sticky bottom-0 bg-cream pt-2 pb-3 grid gap-2"
        onSubmit={(e) => { e.preventDefault(); send(text); }}
      >
        <label htmlFor="question" className="sr-only">Your question</label>
        <textarea
          id="question" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2}
          className="input resize-y" placeholder="Ask about a horse, a pedigree or a farm"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
        />
        <button className="btn btn-primary justify-self-end" disabled={busy || !text.trim()}>
          {busy ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
