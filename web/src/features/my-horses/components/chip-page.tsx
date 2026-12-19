import type { Metadata } from "next";
import { chipAction } from "../actions/chip-action";
import { LONG_TEXT, SHORT_TEXT } from "../domain/text-limits";

export const chipMetadata: Metadata = { title: "Look up a chip" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// /horses/chip: found a loose horse? Scan or type its microchip. If its owner made the numbers Public, the horse's card
// opens; otherwise you learn a horse with that chip is on HorseGPT and can tell the owner (they get your message).
export async function ChipPage({ searchParams }: { searchParams: Promise<{ found?: string; none?: string; told?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto grid max-w-[640px] gap-4">
      <h1 className="text-[26px]">Look up a chip</h1>
      {sp.error && <p role="alert" className="error-box">{sp.error.slice(0, 200)}</p>}
      {sp.told && <p role="status" className="notice">The owner has your message.</p>}
      {sp.none && <p role="status" className="notice">No horse on HorseGPT has that chip.</p>}
      {sp.found && UUID.test(sp.found) ? (
        <form action={chipAction} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="tool" value="tell" /><input type="hidden" name="lookup" value={sp.found} />
          <p role="status" className="font-semibold">A horse with that chip is on HorseGPT.</p>
          <div className="grid gap-1"><label htmlFor="chip-note">Message for the owner</label>
            <textarea id="chip-note" name="note" rows={3} maxLength={LONG_TEXT} required placeholder="Where the horse is, and how to reach you" className="input" /></div>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Tell the owner</button>
        </form>
      ) : (
        <form action={chipAction} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="tool" value="find" />
          <div className="grid gap-1"><label htmlFor="chip-number">Chip number</label>
            <input id="chip-number" name="number" required inputMode="numeric" autoComplete="off" maxLength={SHORT_TEXT} className="input min-h-12 num" /></div>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Look up</button>
        </form>
      )}
    </div>
  );
}
