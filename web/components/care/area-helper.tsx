"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { answerHelperAction } from "@/app/(app)/care/actions";
import { buttonClass } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import { AREA_BY_SLUG, type AreaSlug } from "@/lib/areas";
import type { HelperPrompt } from "@/lib/helper-pick";

type Line = { who: "helper" | "me" | "saved" | "problem"; text: string };

// An area helper: asks one question at a time with big tap answers, saves the answer (as a record or a
// calendar item where it can), says what it saved, then asks the next. Every question can be skipped,
// and the box at the bottom goes to the chat for anything else.
//   variant "card": the one question on Today.  variant "panel": the chat-style helper beside a record page.
export function AreaHelper({ prompts, area, variant = "panel", title, today, className }: {
  prompts: HelperPrompt[]; area: AreaSlug | null; variant?: "card" | "panel" | "strip"; title?: string; today: string; className?: string;
}) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState("");
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const live = useRef<HTMLParagraphElement>(null);
  const ids = useId();
  const p = prompts[i] ?? null;
  const helperArea = p?.area ?? area;
  const name = title ?? (helperArea ? AREA_BY_SLUG[helperArea].helperName : "HorseGPT helper");

  function send(fields: Record<string, string>, said: string) {
    if (!p) return;
    const fd = new FormData();
    fd.set("key", p.key);
    if (p.horseId) fd.set("horse", p.horseId);
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    start(async () => {
      let res: { ok: boolean; reply: string };
      try { res = await answerHelperAction(fd); } catch { res = { ok: false, reply: "That didn't save. Check your signal and try again." }; }
      if (!res.ok) { setLines((l) => [...l, { who: "problem", text: res.reply }]); return; }
      setLines((l) => [...l, { who: "helper", text: p.text }, { who: "me", text: said }, { who: "saved", text: res.reply }]);
      setPicking(false); setDate("");
      setI((n) => n + 1);
      router.refresh();
    });
  }

  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    const q = typed.trim();
    if (!q) return;
    const ctx = helperArea ? `${AREA_BY_SLUG[helperArea].helperName}${p?.horseName ? `, about ${p.horseName}` : ""}: ` : "";
    router.push(`/chat?q=${encodeURIComponent(ctx + q)}`);
  };

  const card = variant !== "panel";
  const strip = variant === "strip";
  const last = lines.at(-1);

  if (strip) {
    // One line above the calendar: "Farrier helper: question" and the answers, nothing else.
    return (
      <section aria-label={name} className={cx("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-line bg-side px-4 py-3", className)}>
        <Image src="/logo-48.png" alt="" width={28} height={28} className="rounded-[8px]" />
        <p className="min-w-0 flex-1 basis-80 text-[16px] long-text" aria-live="polite">
          {p ? <><b>{name}:</b> {p.text}</> : last ? last.text : "Nothing to ask right now."}
        </p>
        {p && (
          <div role="group" aria-label="Answers" className={cx("flex flex-wrap items-center gap-2", pending && "opacity-60")}>
            {p.chips.slice(0, 2).map((c) => c.href ? (
              <Link key={c.index} href={c.href} className={buttonClass(c.primary ? "primary" : "secondary", "sm")}>{c.label}</Link>
            ) : (
              <button key={c.index} type="button" disabled={pending} onClick={() => send({ chip: String(c.index) }, c.label)}
                className={buttonClass(c.index === 0 || c.primary ? "primary" : "secondary", "sm")}>{c.label}</button>
            ))}
            <button type="button" disabled={pending} onClick={() => send({ skip: "1" }, "Not now")} className={buttonClass("secondary", "sm")}>Not now</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby={`${ids}-h`} className={cx("rounded-[16px] border border-line bg-side", card ? "p-4 md:p-5" : "", className)}>
      <header className={cx("flex items-center gap-2.5", card ? "" : "border-b border-line px-4 py-3.5")}>
        <Image src="/logo-48.png" alt="" width={28} height={28} className="rounded-[8px]" />
        <h2 id={`${ids}-h`} className={cx(card ? "text-[15px] font-bold text-muted" : "text-[16.5px]")}>{card ? `${name} asks` : name}</h2>
      </header>

      <div className={cx("grid gap-3", card ? "mt-2" : "p-4")}>
        {/* Panel: the conversation so far. Card: only the last confirm line. */}
        {!card && lines.map((l, n) => <Bubble key={n} line={l} />)}
        {card && last && (last.who === "saved" || last.who === "problem") && <Bubble line={last} />}

        <p ref={live} aria-live="polite" className="sr-only">{last && (last.who === "saved" || last.who === "problem") ? last.text : ""}</p>

        {p ? (
          <div className="grid gap-3">
            {card ? (
              <div>
                <p className="text-[21px] font-semibold leading-snug long-text">{p.text}</p>
                {p.why && <p className="mt-1 text-[15px] text-muted">{p.why}</p>}
              </div>
            ) : (
              <div className="rounded-[16px] border border-line bg-card px-4 py-3 text-[16px] long-text">
                <p>{p.text}</p>
                {p.why && <p className="mt-1 text-[14.5px] text-muted">{p.why}</p>}
              </div>
            )}
            <div role="group" aria-label="Answers" className={cx("flex flex-wrap gap-2.5", pending && "opacity-60")}>
              {p.chips.map((c) => c.href ? (
                <Link key={c.index} href={c.href} className={buttonClass(c.primary ? "primary" : "secondary", "md", "rounded-[14px] px-5")}>{c.label}</Link>
              ) : (
                <Chip key={c.index} disabled={pending} onClick={() => send({ chip: String(c.index) }, c.label)}
                  className={cx("justify-center", c.primary && "border-teal bg-teal text-white hover:bg-teal-dark", card && "max-md:flex-auto")}>
                  {c.label}
                </Chip>
              ))}
              {p.pickDate && !picking && <Chip disabled={pending} onClick={() => setPicking(true)}>Pick a date</Chip>}
            </div>
            {picking && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (date) send({ date }, date); }}>
                <label className="grid gap-1 text-[15px] font-semibold">
                  Date
                  <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="input min-h-14 md:min-h-12" />
                </label>
                <button type="submit" disabled={pending || !date} className={buttonClass("primary")}>Save date</button>
                <button type="button" onClick={() => setPicking(false)} className={buttonClass("ghost")}>Cancel</button>
              </form>
            )}
            <button type="button" disabled={pending} onClick={() => send({ skip: "1" }, "Skip for now")}
              className="justify-self-start min-h-12 rounded-[10px] px-2 text-[15px] font-semibold text-muted underline underline-offset-4 hover:text-ink">
              Skip for now
            </button>
          </div>
        ) : (
          <div className="rounded-[16px] border border-line bg-card px-4 py-3">
            <p className="font-semibold">Nothing to ask right now.</p>
            <p className="text-[15px] text-muted">When something is missing or coming due, the question shows up here. You can still ask anything below.</p>
          </div>
        )}

        {!card && (
          <>
            <form onSubmit={ask} className="mt-1 flex items-center gap-2 rounded-[28px] border border-line bg-card py-1.5 pl-4 pr-1.5 shadow-[var(--shadow-composer)]">
              <label htmlFor={`${ids}-ask`} className="sr-only">Type an answer or a question</label>
              <input id={`${ids}-ask`} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type an answer or a question"
                className="min-h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
              <button type="submit" aria-label="Ask in chat" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark">
                <Icon name="send" size={22} />
              </button>
            </form>
            <p className="text-center text-[13px] text-muted">Not a vet. For a sick or hurt horse, call your vet.</p>
          </>
        )}
      </div>
    </section>
  );
}

function Bubble({ line }: { line: Line }) {
  if (line.who === "me") return <p className="justify-self-end rounded-[16px] bg-teal px-4 py-2.5 font-semibold text-white">{line.text}</p>;
  if (line.who === "saved") return <p className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2 text-[15px] text-ink"><Icon name="check" className="mt-0.5 text-ok" />{line.text}</p>;
  if (line.who === "problem") return <p role="alert" className="flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 text-[15px] text-ink"><Icon name="alert" className="mt-0.5 text-error" />{line.text}</p>;
  return <p className="rounded-[16px] border border-line bg-card px-4 py-3 text-[16px] text-muted long-text">{line.text}</p>;
}
