import type { InviteCounts as Counts } from "../domain/types";

export function InviteCounts({ counts }: { counts: Counts }) {
  const cells = [["Made", counts.made], ["Sent", counts.sent], ["Opened", counts.opened], ["Joined", counts.joined]] as const;
  return (
    <section aria-labelledby="counts" className="grid gap-3">
      <h2 id="counts">Your invites so far</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cells.map(([k, v]) => (
          <div key={k} className="rounded-[14px] border border-line bg-card p-3.5"><dt className="text-[14.5px] text-muted">{k}</dt><dd className="text-[26px] font-bold tabular-nums">{v}</dd></div>
        ))}
      </dl>
    </section>
  );
}
