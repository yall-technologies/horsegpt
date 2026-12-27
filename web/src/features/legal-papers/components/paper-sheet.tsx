import { liveText } from "@core/policy/live";
import { longDate } from "@/lib/care-dates";
import { PRINT_STYLE } from "../config/print-style";
import type { LegalPaper } from "../domain/paper";

/** The paper as it reads and prints: its words, and a line for each side to sign. */
export async function PaperSheet({ p, when }: { p: LegalPaper; when: (iso: string) => string }) {
  const sides = [{ who: p.maker_role ?? "First side", name: p.owner_signed, at: p.owner_signed_at }, { who: p.other_role ?? "Other side", name: p.other_signed, at: p.other_signed_at }];
  return (
    <>
      <style>{PRINT_STYLE}</style>
      <article className="sheet grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6" aria-label="The paper">
        <h2 className="long-text text-[19px]">{p.title}</h2>
        {p.draft_wording && <p className="font-semibold">{await liveText("papers_draft_note")}</p>}
        <p className="long-text whitespace-pre-line" data-no-translate>{p.body}</p>
        <ul className="grid gap-4 border-t border-line pt-3 sm:grid-cols-2" aria-label="Signatures">{sides.map((s) => (
          <li key={s.who} className="min-w-0">
            <p className="text-[14.5px] text-muted">{s.who}</p>
            {s.name ? <p className="long-text"><span className="font-semibold" data-no-translate>{s.name}</span> <span>signed on</span> <span>{s.at ? when(s.at) : ""}</span></p>
              : p.hand_signed_on ? <p><span>Signed on paper on</span> <span>{longDate(p.hand_signed_on)}</span></p>
              : <><p className="print:hidden">Not signed yet</p><p className="hidden pt-6 print:block">Name, signature and date: ______________________</p></>}
          </li>))}</ul>
      </article>
    </>
  );
}
