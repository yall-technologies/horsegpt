import "server-only";
import Link from "next/link";
import { readRows } from "../data/call";
import { dealWhen } from "../services/deal-when";
import { Box, linkClass } from "./section";

type Did = { kind: string; at: string; title: string | null; link: string; detail: string | null };
const WHAT: Record<string, string> = {
  ad: "Their ad", offer: "Offer they made", offer_in: "Offer on their ad", bought: "Deal, buying", sold: "Deal, selling",
  question: "Question on an ad", wanted: "Wanted ad", visit: "Visit or trial",
};

/** What a linked child did on the Marketplace, newest first, with the words other people wrote to them. */
export async function ChildActivity({ child }: { child: string }) {
  const [{ rows, failed }, when] = await Promise.all([readRows<Did>("guardian_teen_market", { p_teen: child }), dealWhen()]);
  if (failed) return <p role="alert">This didn&rsquo;t load. Refresh to try again.</p>;
  if (!rows.length) return <p className="text-muted">Nothing here yet.</p>;
  return (
    <ul className="grid gap-2" aria-label="What your child does here">
      {rows.map((r) => (
        <li key={`${r.kind}-${r.at}-${r.link}`}>
          <Box>
            <p className="text-[14.5px] text-muted"><span>{WHAT[r.kind] ?? "Marketplace"}</span> · <span>{when(r.at)}</span></p>
            <Link href={r.link} className={`${linkClass} inline-flex min-h-11 items-center long-text`} data-no-translate>{r.title ?? "Marketplace"}</Link>
            {r.detail && <p className="whitespace-pre-line long-text" data-no-translate>{r.detail}</p>}
          </Box>
        </li>
      ))}
    </ul>
  );
}
