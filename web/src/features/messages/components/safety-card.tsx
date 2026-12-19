import { Icon } from "@core/ui";
import { REPORT_REASONS } from "@features/trust-safety";
import { safetyReads } from "../services/safety-reads";
import { switchOn } from "../services/switch-on";
import { safetyAction } from "../actions/safety-action";

// Top of a new 1:1 chat: when they joined, people you both follow, groups in common, who follows whom, and the
// location notice. Information only; it blocks no one. Block and report is one tap away.
export async function SafetyCard({ threadId, otherId, name }: { threadId: string; otherId: string; name: string }) {
  const [{ card }, blockReport] = await Promise.all([safetyReads({ card: threadId }), switchOn("messages_block_report_on")]);
  if (!card) return null;
  const joined = card.joinedMonth ? new Date(card.joinedMonth).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const facts = [
    joined && `Joined ${joined}`,
    `${card.mutuals} ${card.mutuals === 1 ? "person" : "people"} you both follow`,
    `${card.groups} ${card.groups === 1 ? "group" : "groups"} in common`,
    card.followsMe ? "Follows you" : "Doesn't follow you",
    card.iFollow ? "You follow them" : "You don't follow them",
  ].filter(Boolean);
  return (
    <section aria-label="About this person" className="grid gap-2 rounded-[14px] border border-line bg-soft px-4 py-3 text-[15px]">
      <h2 className="flex items-center gap-2 text-[16px]"><Icon name="shield" size={18} className="text-teal" />About {name}</h2>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">{facts.map((f) => <li key={String(f)}>{f}</li>)}</ul>
      {card.maybeAbroad && <p className="rounded-[10px] border border-gold-line bg-gold-soft px-3 py-2">This account may be in another country. Be careful with horse sales and payments you can&rsquo;t check.</p>}
      <p className="text-[14px] text-muted">Never send money for a horse you haven&rsquo;t seen or had vetted.</p>
      {blockReport && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Block and report</summary>
          <form action={safetyAction} className="grid gap-2 pb-2">
            <input type="hidden" name="tool" value="block_report" /><input type="hidden" name="user" value={otherId} />
            <label className="grid gap-1 font-semibold">What&rsquo;s wrong
              <select name="reason" required className="input min-h-11 font-normal">{REPORT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="grid gap-1 font-semibold">More detail (optional)<textarea name="note" rows={2} className="input font-normal" /></label>
            <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Block and report</button>
          </form>
        </details>
      )}
    </section>
  );
}
