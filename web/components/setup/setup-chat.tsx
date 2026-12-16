"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { saveChatSetup } from "@/lib/data/setup";
import {
  SECTION_LABEL, answerText, filledCount, plan, sectionQuestionIds, summary,
  type Answers, type Ctx, type Question, type RoleKey, type SectionKey,
} from "@/lib/setup-questions";
import { Button, Icon, buttonClass, cx } from "@/components/ui";

type Turn = { id: string; ask: string; answer: string | null };
type Props = { firstName: string; lastName: string; town: string | null; state: string | null; roles: RoleKey[]; initial: Answers };

const SECTION_ICON: Record<SectionKey, "user" | "horse" | "farm" | "file" | "ribbon" | "calendar" | "heart"> = {
  you: "user", riding: "horse", farm: "farm", horses: "horse", breeding: "file", training: "ribbon", events: "calendar", business: "farm", fan: "heart",
};
const isTypeIt = (s: string) => /\(type it\)$/.test(s);
function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
}

// Chat-style profile setup: one question at a time, big answer chips, Skip on every question, typing always
// allowed. The profile fills in beside it (laptop) or in a bar on top (phone). Ends with a review to edit and save.
export function SetupChat(p: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(p.initial);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [typeIt, setTypeIt] = useState(false);
  const [mode, setMode] = useState<"chat" | "review">("chat");
  const [prefer, setPrefer] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const ctx: Ctx = { firstName: p.firstName, lastName: p.lastName, town: p.town, state: p.state, roles: p.roles, answers, skipped };
  const pl = plan(ctx, { prefer });
  const q = mode === "chat" ? pl.next : null;
  const finishing = !q;
  const qid = q?.id;
  const sections = summary(ctx);

  // New question: preselect its suggested chips (adjusting state while rendering, as React recommends).
  const [shownQ, setShownQ] = useState<string | undefined>(undefined);
  if (qid !== shownQ) {
    setShownQ(qid);
    setSelected(q?.prefill?.(ctx) ?? []);
    setTyped("");
    setTypeIt(false);
  }
  // ...and move focus to it so screen readers hear it (not on first load).
  const firstQ = useRef(true);
  useEffect(() => {
    if (!qid) return;
    if (firstQ.current) { firstQ.current = false; return; }
    questionRef.current?.focus({ preventScroll: true });
    endRef.current?.scrollIntoView({ block: "end" });
  }, [qid]);

  const offline = useSyncExternalStore(subscribeOnline, () => !navigator.onLine, () => false);

  function commit(question: Question, value: string | string[] | null) {
    const ask = question.ask(ctx);
    if (value === null) {
      setSkipped((s) => [...s.filter((x) => x !== question.id), question.id]);
      setTurns((t) => [...t, { id: question.id, ask, answer: null }]);
    } else {
      setSkipped((s) => s.filter((x) => x !== question.id));
      setAnswers((a) => ({ ...a, [question.id]: value }));
      setTurns((t) => [...t, { id: question.id, ask, answer: Array.isArray(value) ? value.join(", ") : value }]);
    }
    if (prefer === question.id) setPrefer(null);
  }

  function pickSingle(chip: string) {
    if (!q) return;
    if (isTypeIt(chip)) { setTypeIt(true); composer.current?.focus(); return; }
    commit(q, chip);
  }
  function toggle(chip: string) {
    if (isTypeIt(chip)) { setTypeIt(true); composer.current?.focus(); }
    setSelected((v) => (v.includes(chip) ? v.filter((x) => x !== chip) : [...v, chip]));
  }
  function nextMulti() {
    if (!q) return;
    const extra = typed.split(",").map((x) => x.trim()).filter(Boolean);
    const all = [...selected.filter((x) => !isTypeIt(x)), ...extra];
    if (all.length === 0) { composer.current?.focus(); return; }
    commit(q, all);
  }
  function onType(e: FormEvent) {
    e.preventDefault();
    const text = typed.trim().slice(0, 120);
    if (!q || !text) return;
    if (q.multi) return nextMulti();
    commit(q, text);
  }
  function edit(key: SectionKey) {
    const ids = sectionQuestionIds(key);
    setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !ids.includes(k))));
    setSkipped((s) => s.filter((x) => !ids.includes(x)));
    setMode("chat");
  }
  function addLater(id: string) {
    setSkipped((s) => s.filter((x) => x !== id));
    setPrefer(id);
    setMode("chat");
  }
  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      // Question ids (setup_answer only knows ids); rows without one are reminders, not questions.
      const later = plan(ctx, { finishing: true }).later.flatMap((r) => (r.id ? [r.id] : []));
      const res = await saveChatSetup({ roles: p.roles, town: p.town, state: p.state, answers, skipped, later });
      if (res.error) { setSaveError(res.error); setSaving(false); return; }
      router.push("/chat");
    } catch {
      setSaveError("Your profile didn't save. Check your signal and tap Save again. Your answers are still here.");
      setSaving(false);
    }
  }

  const filled = filledCount(ctx);
  const laterRows = useMemo(() => plan({ firstName: p.firstName, lastName: p.lastName, town: p.town, state: p.state, roles: p.roles, answers, skipped }, { finishing: true }).later,
    [p, answers, skipped]);

  return (
    <div className="flex h-dvh flex-col bg-main">
      <header className="flex h-[64px] shrink-0 items-center gap-3 border-b border-line px-3 md:px-5">
        <Link href="/chat" className="inline-flex min-h-12 items-center gap-2.5 text-ink no-underline" aria-label="HorseGPT home">
          <Image src="/logo-96.png" alt="" width={40} height={40} className="rounded-lg" priority />
          <span className="text-[19px] font-bold">HorseGPT</span>
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <Progress total={pl.total} position={finishing ? pl.total + 1 : pl.position} />
          <span className="whitespace-nowrap text-[15px] font-semibold text-muted tabular-nums" aria-live="polite">
            {finishing ? "Review" : <><span className="md:hidden">Question {pl.position} of ~{pl.total}</span><span className="hidden md:inline">Question {pl.position} of about {pl.total}</span></>}
          </span>
          {finishing ? (
            plan(ctx).next && <span className="hidden md:block"><Button variant="secondary" size="sm" onClick={() => setMode("chat")}>Back to questions</Button></span>
          ) : (
            <>
              <span className="hidden md:block"><Button variant="secondary" size="sm" onClick={() => setMode("review")}>Finish later</Button></span>
              <button type="button" onClick={() => setMode("review")} aria-label="Finish later and review"
                className="grid h-12 w-12 place-items-center rounded-[10px] text-ink hover:bg-soft md:hidden"><Icon name="close" size={24} /></button>
            </>
          )}
        </div>
      </header>

      {offline && <p role="status" className="border-b border-gold-line bg-gold-soft px-4 py-2 text-[15px] text-ink">No signal. You can keep answering; saving waits until you&rsquo;re back online.</p>}

      {!finishing && (
        <details className="group shrink-0 border-b border-line bg-side md:hidden">
          <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Your profile · <span className="tabular-nums">{filled}</span> filled in</span>
              <span className="block truncate text-[15px] text-muted">{sections.flatMap((s) => s.rows.map(([, v]) => v)).filter((v) => v && v !== "Add later").slice(0, 3).join(" · ")}</span>
            </span>
            <Icon name="chevronDown" className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="max-h-[50dvh] overflow-y-auto px-4 pb-4"><ProfilePanel sections={sections} /></div>
        </details>
      )}

      <div className="flex min-h-0 flex-1">
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {finishing ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-6 md:px-12 md:pt-9">
              <Review sections={sections} onEdit={edit} />
              <div className="mt-6 md:hidden">
                <SaveBox saving={saving} error={saveError} offline={offline} onSave={save} later={laterRows} onAdd={addLater} />
              </div>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 md:px-8">
                <div className="mx-auto grid max-w-[720px] gap-5 pb-6">
                  <div role="log" aria-label="Your answers so far" className="grid gap-5">
                    {turns.map((t, i) => (
                      <div key={i} className="grid gap-4">
                        <Bot><p className="text-[17px] md:text-base">{t.ask}</p></Bot>
                        <p className={cx("max-w-[85%] justify-self-end rounded-[22px] px-5 py-3 text-[17px] md:text-base long-text", t.answer ? "bg-soft" : "border border-dashed border-line text-muted")}>
                          {t.answer ?? "Skipped for now"}
                        </p>
                      </div>
                    ))}
                  </div>
                  {q && (
                    <Bot>
                      <div className="grid gap-3.5">
                        <h1 ref={questionRef} tabIndex={-1} id="q-now" className="text-[17.5px] font-semibold leading-snug md:text-[17px] focus:outline-none">{q.ask(ctx)}</h1>
                        {q.hint?.(ctx) && <p className="-mt-2 text-[15px] text-muted">{q.hint(ctx)}</p>}
                        {(q.chips?.(ctx).length ?? 0) > 0 && (
                          <div role="group" aria-labelledby="q-now" className="flex flex-wrap gap-2.5">
                            {q.chips!(ctx).map((chip) => {
                              const on = q.multi ? selected.includes(chip) : false;
                              return (
                                <button key={chip} type="button" aria-pressed={q.multi ? on : undefined}
                                  onClick={() => (q.multi ? toggle(chip) : pickSingle(chip))}
                                  className={cx("inline-flex min-h-14 items-center gap-2 rounded-full border-[1.5px] px-5 text-[17px] font-semibold md:min-h-[52px] md:text-[16px]",
                                    on ? "border-teal bg-soft text-ink" : "border-line bg-card text-ink hover:bg-side")}>
                                  {on && <Icon name="check" size={18} className="text-teal" />}{chip}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {typeIt && <p className="text-[15px] font-semibold text-ink">Type it in the box below.</p>}
                        <div className="flex flex-wrap gap-2.5">
                          {q.multi && (
                            <Button variant="primary" onClick={nextMulti} disabled={selected.filter((x) => !isTypeIt(x)).length === 0 && !typed.trim()}>
                              Next <Icon name="arrowRight" size={20} />
                            </Button>
                          )}
                          <Button variant="secondary" onClick={() => commit(q, null)}>Skip for now</Button>
                        </div>
                        {q.multi && selected.length === 0 && !typed.trim() && <p className="text-[14.5px] text-muted">Pick one or more, or type below.</p>}
                      </div>
                    </Bot>
                  )}
                  <div ref={endRef} />
                </div>
              </div>
              <form onSubmit={onType} className="shrink-0 px-3 pb-3 pt-1 md:px-8 md:pb-5">
                <div className="mx-auto flex max-w-[768px] items-center gap-2 rounded-[28px] border border-line bg-card py-1.5 pl-5 pr-1.5 shadow-[var(--shadow-composer)]">
                  <label htmlFor="typed" className="sr-only">Or type your answer</label>
                  <input id="typed" ref={composer} value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={120} autoComplete="off"
                    placeholder={typeIt ? "Type it here" : q?.placeholder ?? "Or type your answer"}
                    className="min-h-12 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted md:text-base" />
                  <button type="submit" aria-label="Send answer" disabled={!typed.trim()}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal text-white disabled:opacity-55"><Icon name="send" size={22} /></button>
                </div>
              </form>
            </>
          )}
        </main>
        <aside aria-label={finishing ? "Save" : "Your profile"} tabIndex={0} className="hidden w-[380px] shrink-0 overflow-y-auto border-l border-line bg-side px-6 py-8 md:block">
          {finishing ? (
            <SaveBox saving={saving} error={saveError} offline={offline} onSave={save} later={laterRows} onAdd={addLater} />
          ) : (
            <>
              <h2 className="text-[20px]">Your profile</h2>
              <p className="mt-1 text-[15px] text-muted">Fills in as you answer.</p>
              <div className="mt-4"><ProfilePanel sections={sections} /></div>
              <p className="mt-4 text-[14.5px] text-muted">You can change anything on the last step before it&rsquo;s saved.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function Bot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Image src="/logo-96.png" alt="" width={30} height={30} className="mt-0.5 hidden shrink-0 rounded-full md:block" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Progress({ total, position }: { total: number; position: number }) {
  return (
    <span aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={cx("h-1.5 w-6 rounded-full", i + 1 < position ? "bg-teal" : i + 1 === position ? "bg-gold" : "bg-line")} />
      ))}
    </span>
  );
}

function ProfilePanel({ sections }: { sections: ReturnType<typeof summary> }) {
  return (
    <div className="grid">
      {sections.map((s) => (
        <section key={s.key} className="border-t border-line py-4">
          <h3 className="mb-2 flex items-center gap-2 text-[16px] font-bold"><Icon name={SECTION_ICON[s.key]} size={18} />{SECTION_LABEL[s.key]}</h3>
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-[15.5px]">
            {s.rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className={cx("long-text", v && v !== "Add later" ? "font-semibold" : "text-muted")}>{v ?? "Coming up"}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function Review({ sections, onEdit }: { sections: ReturnType<typeof summary>; onEdit: (k: SectionKey) => void }) {
  return (
    <div className="mx-auto max-w-[904px]">
      <h1 className="text-[30px] md:text-[32px]">Here&rsquo;s your profile</h1>
      <p className="mt-1.5 text-[17px] text-muted">Check it over. Tap Edit to change any part. Nothing is saved until you say so.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2 md:items-start">
        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`sec-${s.key}`} className="rounded-[16px] border border-line bg-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={`sec-${s.key}`}>{SECTION_LABEL[s.key]}</h2>
              {s.key === "you" ? (
                <Link href="/setup" className={buttonClass("secondary", "sm", "no-underline")} aria-label="Edit About you"><Icon name="pencil" size={18} />Edit</Link>
              ) : (
                <Button variant="secondary" size="sm" icon="pencil" onClick={() => onEdit(s.key)} aria-label={`Edit ${SECTION_LABEL[s.key]}`}>Edit</Button>
              )}
            </div>
            <dl className="grid grid-cols-[minmax(110px,40%)_1fr] gap-x-4 gap-y-2.5">
              {s.rows.filter(([, v]) => v !== null).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cx("long-text", v !== "Add later" ? "font-semibold" : "text-muted")}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}

function SaveBox({ saving, error, offline, onSave, later, onAdd }: {
  saving: boolean; error: string | null; offline: boolean; onSave: () => void;
  later: { label: string; id: string | null }[]; onAdd: (id: string) => void;
}) {
  return (
    <div className="grid gap-3">
      <h2 className="text-[20px]">Looks right?</h2>
      {error && <p role="alert" className="error-box">{error}</p>}
      <Button variant="primary" icon="check" onClick={onSave} disabled={saving || offline} className="w-full">
        {saving ? "Saving…" : "Save my profile"}
      </Button>
      <p className="text-[14.5px] text-muted">{offline ? "No signal right now. Save when you're back online." : "You can change any of this later on your profile."}</p>
      {later.length > 0 && (
        <div className="mt-4">
          <h3 className="font-bold">Add later, if you like</h3>
          <p className="text-[14.5px] text-muted">You skipped these or we didn&rsquo;t ask yet. HorseGPT won&rsquo;t ask again today.</p>
          <ul className="mt-2">
            {later.map((r) => (
              <li key={r.label} className="flex min-h-14 items-center justify-between gap-3 border-b border-line py-1.5">
                <span className="long-text">{r.label}</span>
                {r.id ? (
                  <Button variant="secondary" size="sm" onClick={() => onAdd(r.id!)} aria-label={`Add ${r.label}`}>Add</Button>
                ) : (
                  <span className="text-[14px] text-muted">After saving</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
