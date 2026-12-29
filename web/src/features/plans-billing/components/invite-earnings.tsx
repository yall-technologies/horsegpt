import Link from "next/link";
import { Badge, ButtonLink } from "@core/ui";

// "Earn from invites": members earn from the paid accounts they invite, through Yalls Affiliates.
// The amounts are on /invite/earnings, where practice sales are kept apart from real money. Paying out isn't open yet.
export function InviteEarnings() {
  return (
    <section aria-labelledby="earn-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
      <h2 id="earn-h" className="text-[19px]">Earn from invites</h2>
      <p className="long-text">
        Members earn from the paid accounts they invite, through <Link href="/legal/invite-program">Yalls Affiliates</Link>.
        Earnings come only from real paid plans and aren&rsquo;t guaranteed. Each invite link is for one person and works once.
      </p>
      <dl className="flex flex-wrap items-center gap-2">
        <dt className="font-semibold">Paying out to a bank:</dt>
        <dd><Badge tone="sample">Coming soon</Badge></dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/invite" variant="secondary" icon="invite" className="w-full sm:w-auto">Invite someone</ButtonLink>
        <ButtonLink href="/invite/earnings" variant="secondary" icon="wallet" className="w-full sm:w-auto">See your earnings</ButtonLink>
      </div>
    </section>
  );
}
