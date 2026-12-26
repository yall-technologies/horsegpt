import { openDispute } from "@/lib/data/people";
import { Button } from "@core/ui";

export type DisputeAt = { page: string; back: string };

// Say the ownership is wrong (R21). The database only takes it from people on this horse's page; it stops changes until an admin settles it.
export function DisputeForm({ at, what }: { at: DisputeAt; what: string }) {
  return (
    <details className="rounded-[16px] border border-line bg-card p-3">
      <summary className="inline-flex min-h-12 cursor-pointer items-center px-1 font-semibold">Ownership is wrong?</summary>
      <form action={openDispute} className="mt-2 grid gap-3">
        <input type="hidden" name="page" value={at.page} />
        <input type="hidden" name="back" value={at.back} />
        <label htmlFor="dispute-reason" className="grid gap-1.5">
          <span className="font-semibold">What is wrong, and what proof do you have?</span>
          <textarea id="dispute-reason" name="reason" required minLength={3} maxLength={1000} rows={3} className="input" />
        </label>
        <p className="text-[14.5px] text-muted">Once you send this, nobody can add, remove or sell on {what} until HorseGPT staff settle it. The owners can see it was opened.</p>
        <Button type="submit" variant="secondary" className="w-full md:w-auto md:justify-self-start">Send to HorseGPT staff</Button>
      </form>
    </details>
  );
}
