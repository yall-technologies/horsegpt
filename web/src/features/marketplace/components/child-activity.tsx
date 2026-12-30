import "server-only";
import Link from "next/link";
import { STATUS_LABEL, type ListingStatus } from "@/lib/market/seller";
import { usd } from "@/lib/market/core";
import { readRows } from "../data/call";
import { QUIET_LINE } from "../domain/deal-state";
import { OFFER_STATUS, VISIT_KIND, VISIT_STATUS } from "../domain/offer-words";
import { dealWhen } from "../services/deal-when";
import { Box, linkClass } from "./section";
import { Fact } from "./visit-card";

type Did = {
  kind: string; at: string; title: string | null; link: string; sub: string | null; state: string | null; cents: number | string | null;
  who: string | null; wrote: "buyer" | "seller" | null; note: string | null; answer: string | null;
};
const WHAT: Record<string, string> = {
  ad: "Their ad", offer: "Offer they made", offer_in: "Offer on their ad", bought: "Deal, buying", sold: "Deal, selling",
  question: "Question on an ad", wanted: "Wanted ad", visit: "Visit or trial",
};

/** Where one line stands, in words. */
function stands(r: Did): string | null {
  if (!r.state) return null;
  if (r.kind === "ad") return STATUS_LABEL[r.state as ListingStatus] ?? null;
  return (r.kind === "visit" ? VISIT_STATUS : OFFER_STATUS)[r.state] ?? null;
}
const Said = ({ words }: { words: string }) => <span className="whitespace-pre-line" data-no-translate={words === QUIET_LINE ? undefined : true}>{words}</span>;

/** What a linked child did on the Marketplace, newest first, with who wrote which words. */
export async function ChildActivity({ child }: { child: string }) {
  const [{ rows, failed }, when] = await Promise.all([readRows<Did>("guardian_teen_market", { p_teen: child }), dealWhen()]);
  if (failed) return <p role="alert">This didn&rsquo;t load. Refresh to try again.</p>;
  if (!rows.length) return <p className="text-muted">Nothing here yet.</p>;
  return (
    <ul className="grid gap-2" aria-label="What your child does here">
      {rows.map((r) => {
        const state = stands(r);
        return (
          <li key={`${r.kind}-${r.at}-${r.link}`}>
            <Box>
              <p className="text-[14.5px] text-muted"><span>{(r.sub && VISIT_KIND[r.sub]) || (WHAT[r.kind] ?? "Marketplace")}</span> · <span>{when(r.at)}</span></p>
              <Link href={r.link} className={`${linkClass} inline-flex min-h-11 items-center long-text`} data-no-translate>{r.title ?? "Marketplace"}</Link>
              <dl className="grid gap-1 text-[15px]">
                {r.cents !== null && <Fact label="Amount"><span className="num">{usd(Number(r.cents))}</span></Fact>}
                {state && <Fact label="Where it stands">{state}</Fact>}
                {r.kind === "visit" && r.who && <Fact label="Who is coming"><span data-no-translate>{r.who}</span></Fact>}
                {r.kind !== "visit" && r.who && <Fact label="With"><span data-no-translate>{r.who}</span></Fact>}
                {r.note && <Fact label={r.wrote === "seller" ? "Seller said" : "Buyer said"}><Said words={r.note} /></Fact>}
                {r.answer && <Fact label="Seller said"><Said words={r.answer} /></Fact>}
              </dl>
            </Box>
          </li>
        );
      })}
    </ul>
  );
}
