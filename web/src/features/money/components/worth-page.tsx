import "server-only";
import { Sheet } from "@/components/care/sheet";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { removeAsset } from "../actions/remove-asset";
import { bookAssets } from "../data/assets";
import { pickBook } from "../data/books";
import { horseChoices } from "../data/horses";
import { ASSET_KINDS, netWorth, type Asset } from "../domain/assets";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { ActButton } from "./act-button";
import { AssetForm } from "./asset-form";
import { MoneyFrame } from "./money-frame";
import { WorthTotals } from "./worth-totals";

export async function WorthPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, packetOn] = await Promise.all([pickBook(sp.book), readLiveFlag("money_lender_packet")]);
  const [assets, horses] = book.canChange ? await Promise.all([bookAssets(book), horseChoices(book.barnId)]) : [null, []];
  const row = (a: Asset) => (
    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <span className="long-text min-w-0 flex-1 basis-40"><span className="block font-semibold">{a.name}</span><span className="block text-[14.5px] text-muted">{ASSET_KINDS[a.kind]}</span></span>
      <span className="num text-[18px] font-semibold">{dollars(a.cents)}</span>
      <span className="flex basis-full flex-wrap gap-2">
        <Sheet label="Change" title={`Change ${a.name}`} icon="pencil" variant="secondary"><AssetForm book={book.key} horses={horses} asset={a} /></Sheet>
        <ActButton action={removeAsset} fields={{ id: a.id }} label="Remove" sure="Tap again to remove" about={a.name} />
      </span>
    </li>
  );
  return (
    <MoneyFrame title="Own and owe" sub="What you have and what you still owe, at your own figures." section="more" path="/money/worth" book={book} books={books}>
      {!assets ? <p>Only the person who keeps these books can see what is owned and owed.</p>
        : assets.state !== "ok" ? <ErrorState title="The list didn't load." body="Reload the page to try again." /> : (
          <div className="grid gap-6">
            <div className="flex flex-wrap gap-3">
              <Sheet label="Add something" title="Add something you own or owe"><AssetForm book={book.key} horses={horses} /></Sheet>
              {packetOn && <ButtonLink href={inBook("/money/worth/packet", book)} icon="doc">Lender packet</ButtonLink>}
            </div>
            {assets.rows.length === 0 ? <p className="text-muted">Nothing is listed yet. Add your horses, trailer, land or a loan.</p> : (
              <>
                <WorthTotals {...netWorth(assets.rows)} />
                <div className="grid items-start gap-4 lg:grid-cols-2">
                  {(["own", "owe"] as const).map((side) => (
                    <section key={side} aria-label={side === "own" ? "What you own" : "What you owe"}>
                      <h2 className="mb-2 text-[19px]">{side === "own" ? "What you own" : "What you owe"}</h2>
                      <ul className="grid gap-2">{assets.rows.filter((a) => a.side === side).map(row)}</ul>
                    </section>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
    </MoneyFrame>
  );
}
