import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { getGiftCheckout } from "@features/plans-billing/server";
import { isUuid } from "../../domain/social-core";
import { recordGift } from "../creator-data";

export const giftDoneMetadata: Metadata = { title: "Gift sent" };

// Stripe sends the giver back here. The gift is written only after Stripe says this session was paid by this
// member; the row holds the checkout id, never the amount. Opening this page twice is safe.
export async function GiftDoneScreen({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  const s = me && sp.session_id ? await getGiftCheckout(sp.session_id) : null;
  const m = s?.metadata ?? {};
  const paid = !!s && s.payment_status === "paid" && m.kind === "creator_gift" && m.giver === me?.userId && isUuid(m.creator);
  const saved = paid ? await recordGift({ giver: me!.userId, creator: m.creator!, post_id: isUuid(m.post) ? m.post! : null, billing_ref: s!.id, note: m.note || null }) : null;
  const post = isUuid(m.post) ? m.post : null;
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      {saved?.ok ? <PageHeader title="Thank you!" sub="Your gift went through." />
        : paid ? <PageHeader title="Paid, still saving" sub={saved?.error ?? "Reload in a minute."} />
        : <PageHeader title="Almost there" sub="Stripe hasn't confirmed the payment yet. This can take a minute. Reload to check again." />}
      {post && <Link href={`/feed/${post}`} className="inline-flex min-h-12 items-center font-semibold">Back to the post</Link>}
    </div>
  );
}
