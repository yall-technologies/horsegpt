import "server-only";
import { longDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { removeTrip } from "../actions/remove-trip";
import { EXPORT_ROWS, YMD } from "../config/money-limits";
import { pickBook } from "../data/books";
import { listCategories } from "../data/categories";
import { horseChoices, horseNames } from "../data/horses";
import { bookLines } from "../data/lines";
import { dollars } from "../domain/dollars";
import { parseMileage } from "../domain/mileage";
import { parseRates } from "../domain/mileage-rates";
import { ActButton } from "./act-button";
import { MileageForm } from "./mileage-form";
import { MoneyFrame } from "./money-frame";

export async function MileagePage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, tz, note, rateText, categories] = await Promise.all([pickBook(sp.book), getTz(), liveText("money_tax_note"), liveText("money_mileage_rates"), listCategories()]);
  const today = todayIn(tz);
  const year = today.slice(0, YMD.year);
  const category = categories.find((c) => c.key === "mileage" && !c.mine);
  const [list, names, horses] = await Promise.all([
    bookLines(book, { from: `${year}-01-01`, to: `${year}-12-31`, direction: "out", category: category?.id ?? null, limit: EXPORT_ROWS }),
    horseNames(book), book.canChange ? horseChoices(book.barnId) : [],
  ]);
  const trips = list.rows.map((line) => ({ line, trip: parseMileage(line.notes) }));
  const miles = trips.reduce((n, t) => n + (t.trip?.miles ?? 0), 0);
  return (
    <MoneyFrame title="Mileage" sub="Miles you haul to shows, the vet and the clinic." section="more" path="/money/mileage" book={book} books={books}>
      <div className="grid gap-6">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {book.canChange && <Card><h2 className="mb-3 text-[19px]">Log a trip</h2><MileageForm key={book.key} book={book.key} horses={horses} rates={parseRates(rateText)} today={today} /></Card>}
          <Card>
            <h2 className="mb-1 text-[19px]">This year so far</h2>
            <p className="num text-[28px] font-semibold" data-testid="miles-total">{miles.toLocaleString("en-US", { maximumFractionDigits: 1 })} miles</p>
            <p className="num" data-testid="miles-dollars">{dollars(list.rows.reduce((n, t) => n + t.cents, 0))}</p>
            <p className="mt-3 text-muted">Keep the day, the miles and the reason for each trip.</p>
            <p role="note" className="mt-3 text-[14.5px] text-muted">{note}</p>
          </Card>
        </div>
        <section aria-labelledby="trips">
          <h2 id="trips" className="mb-2 text-[19px]">Trips</h2>
          {list.state !== "ok" ? <ErrorState title="The trips didn't load." body="Reload the page to try again." />
            : trips.length === 0 ? <p className="text-muted">No trips logged this year.</p> : (
              <ul className="grid gap-2">
                {trips.map(({ line, trip }) => {
                  const who = line.parts.map((p) => names.get(p.animalId) ?? "A horse").join(", ");
                  return (
                    <li key={line.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                      <span className="num basis-full text-muted">{longDate(line.day)}</span>
                      <span className="long-text min-w-0 flex-1">
                        <span className="block font-semibold">{trip ? `${trip.miles} miles at ${trip.rateCents} cents` : "Trip"}</span>
                        <span className="block text-[14.5px] text-muted">{[who, trip?.route].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="num text-[18px] font-semibold">{dollars(line.cents)}</span>
                      {book.canChange && !line.locked && <ActButton action={removeTrip} fields={{ id: line.id }} label="Remove" sure="Tap again to remove" about={`trip on ${longDate(line.day)}`} />}
                      {line.locked && <span className="text-[14.5px] text-muted">Closed month</span>}
                    </li>
                  );
                })}
              </ul>
            )}
        </section>
      </div>
    </MoneyFrame>
  );
}
