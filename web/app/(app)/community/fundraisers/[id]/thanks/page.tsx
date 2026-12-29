import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card, Icon, PageHeader } from "@core/ui";
import { BackLink } from "@/components/community/view";
import { money } from "@/lib/community";
import { getFundraiser, myDonation } from "@/lib/data/community-board";
import { confirmGift } from "@features/plans-billing/server";

export const metadata: Metadata = { title: "Thank you" };

// Stripe sends the donor back here. The gift counts only after the server checks with Stripe that it was paid
// (same session, same amount). Opening this page twice is safe.
export default async function ThanksPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gift?: string; session_id?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const session = sp.session_id ?? "";
  // The fundraiser's own words don't wait for the gift. The gift's steps stay in order: find it, match it, then ask Stripe.
  const [{ gift, state }, { rows: [f] }] = await Promise.all([giftState(id, sp.gift ?? "", session), getFundraiser(id)]);
  return (
    <div className="mx-auto max-w-xl">
      <BackLink href={`/community/fundraisers/${id}`}>Back to the fundraiser</BackLink>
      {state === "paid" ? (
        <>
          <PageHeader title="Thank you!" sub={`Your gift of ${money(gift!.amount_cents)}${f ? ` to ${f.title}` : ""} went through.`} />
          <Card className="grid gap-3">
            <p className="flex items-center gap-2 font-semibold"><Icon name="heart" className="text-teal" />{f?.profile?.name ?? "The page"} says:</p>
            <p className="long-text whitespace-pre-line">{f?.thank_you || "Thank you so much. Every bit helps our horses."}</p>
          </Card>
          <div className="mt-5"><ButtonLink href={`/community/fundraisers/${id}`} variant="primary">See the fundraiser</ButtonLink></div>
        </>
      ) : state === "waiting" ? (
        <>
          <PageHeader title="Almost there" sub="Stripe hasn't confirmed the payment yet." />
          <p className="notice">This can take a minute. <Link href={`/community/fundraisers/${id}/thanks?gift=${sp.gift}&session_id=${encodeURIComponent(session)}`}>Check again</Link>. If you were charged and it doesn&rsquo;t show, write to support@horsegpt.com.</p>
        </>
      ) : (
        <>
          <PageHeader title="We couldn't find that gift" />
          <p className="error-box" role="alert">Nothing on this link matches a gift from you. <Link href={`/community/fundraisers/${id}`}>Go to the fundraiser</Link></p>
        </>
      )}
    </div>
  );
}

async function giftState(id: string, giftId: string, session: string) {
  const gift = await myDonation(giftId);
  let state: "paid" | "waiting" | "unknown" = "unknown";
  if (gift && gift.fundraiser_id === id && gift.stripe_session === session) {
    if (gift.status === "paid") state = "paid";
    else state = (await confirmGift(gift, session)) ? "paid" : "waiting";
  }
  return { gift, state };
}
