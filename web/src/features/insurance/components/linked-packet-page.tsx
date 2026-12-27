import "server-only";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/riding/print-button";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { openPacketLink } from "../services/open-packet-link";
import { PacketSheet } from "./packet-sheet";

const PAGE = "mx-auto grid max-w-[640px] gap-5 px-5 py-8";

/** What a private packet link opens, for an insurer without an account. */
export async function LinkedPacketPage({ params }: { params: Promise<{ code: string }> }) {
  const p = await openPacketLink((await params).code);
  if (p === "down") return <PublicPage className={PAGE}><h1>This didn&apos;t load</h1><p role="alert">Check your signal and open the link again.</p></PublicPage>;
  if (!p) notFound();
  return (
    <PublicPage className={PAGE}>
      <Logo />
      <h1>Claim packet</h1>
      <PacketSheet facts={{ from: p.from, company: p.company, number: p.policy_no, kind: p.kind, horse: p.horse, day: p.happened_on, what: p.what, claimNo: p.claim_no, askedCents: p.asked_cents, note: p.note }}
        items={p.items.map((i) => ({ kind: i.kind, day: i.on, title: i.title, words: i.words, amountCents: i.amount_cents, href: i.href }))} />
      <p className="text-[14.5px] text-muted">The sender picked these records. HorseGPT has not checked them.</p>
      <div className="print:hidden"><PrintButton /></div>
    </PublicPage>
  );
}
