import type { Metadata } from "next";
import Link from "next/link";
import { businessForCode, claimBusiness } from "@/lib/data/business-directory";
import { trackAttrs } from "@features/admin-support";
import { Button, Card, Icon } from "@core/ui";

export const metadata: Metadata = { title: "Claim your business" };

// Landing page for a "claim this business" link. The link only says which business; the proof is still the
// member's phone, confirmed by a text code. A used or expired link sends people to the directory.
export default async function ClaimLink({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = /^[a-f0-9]{36}$/.test(code) ? await businessForCode(code) : null;
  if (!b) {
    return (
      <div className="mx-auto grid max-w-[640px] gap-4">
        <h1>This claim link is used up or expired</h1>
        <p>You can still find your business and claim it from its page.</p>
        <Link href="/businesses" className="inline-flex min-h-12 items-center gap-1 font-semibold">Open the business directory<Icon name="chevronRight" /></Link>
      </div>
    );
  }
  return (
    <div className="mx-auto grid max-w-[640px] gap-4">
      <h1 className="long-text">Claim {b.name}</h1>
      <Card className="grid gap-3">
        <p className="text-[16px]">{[b.type_label, [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
        <p className="text-[16px]">If your confirmed cell phone is one of the numbers listed for this business, the page is yours right away. If not, HorseGPT staff check it.</p>
        <form action={claimBusiness} {...trackAttrs("directory_claim_started", { listing_id: b.listing_id })}>
          <input type="hidden" name="code" value={code} />
          <Button type="submit" variant="primary" className="w-full sm:w-auto">Claim this business</Button>
        </form>
        <Link href={`/businesses/${b.slug}`} className="font-semibold">See the business page first</Link>
      </Card>
    </div>
  );
}
