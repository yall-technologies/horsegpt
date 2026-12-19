import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { giftPaymentsReady } from "@features/plans-billing/server";
import { isUuid } from "../../domain/social-core";
import { creatorBits, giftTarget } from "../creator-data";
import { GiftForm } from "../creator-forms";

export const giftMetadata: Metadata = { title: "Send a gift" };

// A gift or tip on a post. Checkout is Stripe through Plans and Billing; the commission rule applies on net there.
export async function GiftScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [target, bits] = await Promise.all([giftTarget(id), creatorBits([id])]);
  if (!target) notFound();
  const open = bits.get(id)?.gifts_open ?? false;
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      <Link href={`/feed/${id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the post</Link>
      <PageHeader title="Send a gift" sub="It goes to the person who posted. Nothing is charged until you finish checkout." />
      {target.body && <p className="line-clamp-3 rounded-[14px] border border-line p-3 long-text">{target.body}</p>}
      {!open ? <p className="notice">Gifts are off for this post.</p>
        : !giftPaymentsReady() ? <p className="notice">Payments aren&rsquo;t switched on yet. Nothing can be charged.</p>
        : <GiftForm post={id} />}
    </div>
  );
}
