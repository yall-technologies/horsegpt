import type { ReactNode } from "react";
import { fmtDay } from "@/lib/care-dates";
import { Logo } from "@core/ui/logo";
import { STATES, paperCode, showCode } from "../domain/papers";
import { openPapers } from "../services/open-papers";
import { paperRules } from "../services/paper-rules";
import { PaperFactsList } from "./paper-facts";

const Frame = ({ children }: { children: ReactNode }) => <main id="main" className="mx-auto grid min-h-dvh max-w-[640px] content-start gap-6 bg-main px-5 pb-12 pt-6"><Logo />{children}</main>;

/** What a paper's code opens, for anyone, with or without an account. */
export async function PaperPage({ params }: { params: Promise<{ code: string }> }) {
  const code = paperCode(decodeURIComponent((await params).code));
  const [view, rules] = await Promise.all([code ? openPapers(code) : null, paperRules()]);
  if (view === "down") return <Frame><h1>These papers didn&rsquo;t load</h1><p role="alert">Check your signal and open it again.</p></Frame>;
  if (!code || !view) return <Frame><h1>No papers have this code</h1><p>Check the letters and numbers against the paper.</p></Frame>;
  const state = STATES[view.state];
  return (
    <Frame>
      <header className="grid gap-2"><h1>{state.title}</h1><p className={state.good ? "notice" : "error-box"}>{state.body}</p></header>
      <section aria-labelledby="paper-horse" className="grid gap-3">
        <h2 id="paper-horse" className="long-text">{view.facts.name}</h2>
        {view.facts.barn_name && <p className="long-text">{view.facts.barn_name}</p>}
        <PaperFactsList facts={view.facts} checked={view.dna_checked} breedPapers={view.breed_papers} />
        <p className="text-muted">Made on <span>{fmtDay(view.made_on)}</span>. <span className="tabular-nums">{showCode(code)}</span></p>
      </section>
      <p className="text-muted long-text">{rules.words}</p>
    </Frame>
  );
}
