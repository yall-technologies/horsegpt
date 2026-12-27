import "server-only";
import { EmptyState, Icon } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { db } from "@core/data/db";
import { longDate } from "@/lib/care-dates";
import { stateSigns, type StateSign } from "../data/state-signs";
import { PRINT_STYLE } from "../config/print-style";
import { Failed, PapersFrame, PartOff, partOn } from "./frame";
import { PrintButton } from "./print";
import { StatePicker } from "./state-picker";

/** One state's horse liability law, and its sign to print when we have its exact words. */
export async function SignsPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const frame = { title: "State signs", sub: "Many states have a law about the risks of horses, and some tell barns to post a sign.", tab: "signs" } as const;
  if (!(await partOn("papers_state_signs"))) return <PapersFrame {...frame}><PartOff name="The state signs page" /></PapersFrame>;
  const [{ state }, signs, me] = await Promise.all([searchParams, stateSigns(), getMe()]);
  if (signs.state !== "ok") return <PapersFrame {...frame}><Failed what="The state signs didn't load" /></PapersFrame>;
  const home = state || !me ? null : (await (await db()).sb.from("accounts").select("residence_state").eq("user_id", me.userId).maybeSingle()).data?.residence_state;
  const shown = signs.rows.find((s) => s.state === (state ?? home));
  return (
    <PapersFrame {...frame}>
      <StatePicker states={signs.rows.map((s) => [s.state, s.name])} current={shown?.state ?? ""} />
      {shown ? <OneState s={shown} /> : <EmptyState icon="pin" title="Pick a state" body="See its law and, where we have it, its sign." />}
    </PapersFrame>
  );
}
const OneState = ({ s }: { s: StateSign }) => (
  <>
    <style>{PRINT_STYLE}</style>
    {s.sign_text ? <>
      <article className="sheet grid gap-4 rounded-[16px] border-2 border-ink bg-card p-6 text-center" aria-label={`The sign for ${s.name}`}><p className="long-text whitespace-pre-line text-[26px] font-bold leading-snug print:text-[60px]" data-no-translate>{s.sign_text}</p></article>
      <div className="no-print"><PrintButton label="Print this sign" /></div>
      <p className="no-print">Check the law for the size of the letters and where the sign goes.</p>
    </> : <p className="no-print rounded-[14px] border border-gold bg-gold-soft px-4 py-3">We don&rsquo;t have checked sign wording for this state yet, so there is nothing to print. {s.source_url ? "Read the law below, or ask an attorney." : "Ask an attorney in this state."}</p>}
    <dl className="no-print grid gap-2">
      <div><dt className="text-[14.5px] text-muted">State</dt><dd>{s.name}</dd></div>
      <div><dt className="text-[14.5px] text-muted">The law</dt><dd data-no-translate={s.cite ? true : undefined}>{s.cite ?? "We haven't found one."}</dd></div>
      {s.checked_on && <div><dt className="text-[14.5px] text-muted">Wording read on</dt><dd>{longDate(s.checked_on)}</dd></div>}
    </dl>
    {s.source_url && <p className="no-print"><a href={s.source_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-teal-dark underline underline-offset-4"><span>{s.cite ? "Read the law" : "Where we looked"}</span><Icon name="arrowRight" size={16} /></a></p>}
  </>
);
