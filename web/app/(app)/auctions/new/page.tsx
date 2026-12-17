import type { Metadata } from "next";
import { myActiveListings, serverNow } from "@/lib/data/auctions";
import { getTz } from "@/lib/tz";
import { NO_PAYMENT_TEXT, isoToZonedInput } from "@/lib/sales/auction";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { HostForm } from "@/components/auctions/host-form";

export const metadata: Metadata = { title: "Host an online sale" };

// Host a timed online sale from my active listings.
export default async function NewAuctionPage() {
  const [r, tz] = await Promise.all([myActiveListings(), getTz()]);
  const start = Math.ceil((serverNow() + 30 * 60_000) / 3_600_000) * 3_600_000; // next full hour, at least 30 minutes away
  const endDay = isoToZonedInput(start + 3 * 86_400_000, tz).slice(0, 10);
  const times = { start: isoToZonedInput(start, tz), end: `${endDay}T19:00` };
  const tzLabel = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(start)).find((p) => p.type === "timeZoneName")?.value ?? tz;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Host an online sale" sub={<>Sell your listed horses by timed online bidding. {NO_PAYMENT_TEXT}</>} />
      {r.state === "error" ? <ErrorState title="Your listings didn't load" body="Nothing is lost. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="horse" title="Listings aren't switched on yet" body="An online sale is made from your active listings. They open soon." action={{ label: "See online auctions", href: "/auctions" }} />
        : !r.rows.length ? <EmptyState icon="horse" title="Post a listing first" body="Each lot in an online sale is one of your active listings, with its photos and facts. Post one, then come back." action={{ label: "Post a listing", href: "/market/new" }} />
        : <HostForm listings={r.rows} times={times} tzLabel={tzLabel} />}
    </div>
  );
}
