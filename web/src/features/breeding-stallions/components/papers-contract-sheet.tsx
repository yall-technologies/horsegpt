import { Badge } from "@core/ui/badge";
import { CONTRACT_WORDS, waitedWords } from "../domain/contract-words";
import type { Contract } from "../domain/papers-types";
import { SignedLine } from "./papers-signed-line";
import { ContractTerms } from "./papers-terms";

const SIDE_WORDS = { stallion: "For the stallion", mare: "For the mare" } as const;
const TONE = { sent: "warn", signed: "ok", declined: "danger", void: "neutral" } as const;

export function ContractSheet({ c, tz, waited, late }: { c: Contract; tz: string; waited: number; late: boolean }) {
  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[c.state]}>{CONTRACT_WORDS[c.state]}</Badge>
        {c.state === "sent" && <span className="text-[15px] text-muted">{waitedWords(waited)}</span>}
        {late && <Badge tone="danger">Late</Badge>}
        {c.on_paper && <span className="text-[15px] text-muted">Signed on paper</span>}
      </p>
      {c.done_note && <p className="long-text">Note: {c.done_note}</p>}
      <ContractTerms terms={c.terms} />
      {c.words_hidden
        ? <p role="note" className="rounded-[12px] border border-line bg-side px-3 py-3">You are under 18. The wording shows once a parent is linked to your account.</p>
        : <p className="whitespace-pre-line long-text">{c.body}</p>}
      <div className="grid gap-1 border-t border-line pt-3">
        {c.signatures.map((s) => <SignedLine key={s.side} who={SIDE_WORDS[s.side]} name={s.typed_name} at={s.signed_at} tz={tz} forMinor={s.for_minor} />)}
        {c.state === "sent" && <p className="text-muted">For the mare: not signed yet.</p>}
      </div>
    </article>
  );
}
