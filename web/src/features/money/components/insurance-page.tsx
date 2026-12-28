import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveNumbers } from "@core/policy/live";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { pickBook } from "../data/books";
import { policiesOfBook } from "../data/policies";
import { horseChoices, horseNames } from "../data/horses";
import { endingFirst } from "../domain/policy";
import { MoneyFrame } from "./money-frame";
import { PolicySheet } from "./insurance-forms";
import { PolicyCard } from "./policy-card";

export async function InsurancePage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const [{ book, books }, on] = await Promise.all([pickBook((await searchParams).book), readLiveFlag("money_policies")]);
  const frame = (action: React.ReactNode, children: React.ReactNode) => (
    <MoneyFrame title="Insurance" sub="Your policies, who to call, and how claims went." section="more" path="/money/insurance" book={book} books={books} action={action}>{children}</MoneyFrame>
  );
  if (!on) return frame(null, <p>Insurance is switched off right now.</p>);
  if (!book.canChange) return frame(null, <p>Only the person who keeps these books can see insurance.</p>);

  const today = todayIn(await getTz());
  const [{ state, policies }, horses, names, { money_policy_remind_days: soonDays }] = await Promise.all([
    policiesOfBook(book), horseChoices(book.barnId), horseNames(book), liveNumbers(["money_policy_remind_days"] as const),
  ]);
  if (state !== "ok") return frame(null, <ErrorState title="Insurance didn't load." body="It may be a weak signal. Reload the page to try again." />);
  const add = <PolicySheet barnId={book.barnId} horses={horses} />;
  if (policies.length === 0) {
    return frame(null, <EmptyState icon="shield" title="No policies yet" body="Put in a policy to keep the claim number handy and get a reminder before it ends.">{add}</EmptyState>);
  }
  return frame(add, (
    <ul className="grid gap-3" aria-label="Your policies">
      {endingFirst(policies, today).map((p) => (
        <PolicyCard key={p.id} policy={p} horse={p.horseId ? names.get(p.horseId) ?? null : null} horses={horses} barnId={book.barnId} today={today} soonDays={soonDays} />
      ))}
    </ul>
  ));
}
