import Link from "next/link";
import { ButtonLink } from "@core/ui";

// "Earn from invites": members earn from the paid accounts they invite, through the invite program.
// No amounts are shown until the program is live: the panel says plainly that it isn't open.
export function InviteEarnings() {
  return (
    <section aria-labelledby="earn-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
      <h2 id="earn-h" className="text-[19px]">Earn from invites</h2>
      <p className="long-text">
        Members earn from the paid accounts they invite, through <Link href="/legal/invite-program">the invite program</Link>.
        Earnings come only from real paid plans and aren&rsquo;t guaranteed. Each invite link is for one person and works once.
      </p>
      <p className="font-semibold">Earnings aren&rsquo;t open yet.</p>
      <ButtonLink href="/invite" variant="secondary" icon="invite" className="w-full sm:w-auto sm:justify-self-start">Invite someone</ButtonLink>
    </section>
  );
}
