import Link from "next/link";
import { Badge, ButtonLink } from "@/components/ui";

// "Earn from invites": members earn from the paid accounts they invite, through Yalls Affiliates.
// No amounts are shown until the program is live: earnings say "Coming soon".
export function InviteEarnings() {
  return (
    <section aria-labelledby="earn-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
      <h2 id="earn-h" className="text-[19px]">Earn from invites</h2>
      <p className="long-text">
        Members earn from the paid accounts they invite, through <Link href="/legal/invite-program">Yalls Affiliates</Link>.
        Earnings come only from real paid plans and aren&rsquo;t guaranteed. Each invite link is for one person and works once.
      </p>
      <dl className="flex flex-wrap items-center gap-2">
        <dt className="font-semibold">Your earnings:</dt>
        <dd><Badge tone="sample">Coming soon</Badge></dd>
      </dl>
      <ButtonLink href="/invite" variant="secondary" icon="invite" className="w-full sm:w-auto sm:justify-self-start">Invite someone</ButtonLink>
    </section>
  );
}
