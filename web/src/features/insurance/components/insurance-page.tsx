import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { BookSwitcher } from "@features/money";
import { horseNames, pickBook } from "@features/money/server";
import { todayIn } from "@/lib/care-dates";
import { coverChoices } from "../data/choices";
import { openClocks } from "../data/clocks";
import { formChoices } from "../data/form-choices";
import { policiesOfBook } from "../data/policies";
import { endingFirst } from "../domain/policy";
import { ClockList } from "./clock-list";
import { CoverFrame } from "./cover-frame";
import { CoverGate } from "./cover-gate";
import { PolicyCard } from "./policy-card";
import { PolicySheet } from "./policy-form";

type Search = Promise<{ book?: string }>;

async function Policies({ searchParams }: { searchParams: Search }) {
  const { book, books } = await pickBook((await searchParams).book);
  const frame = (action: React.ReactNode, children: React.ReactNode) => (
    <CoverFrame title="Insurance" sub="Your policies, who to call, and how claims went." tab="policies" action={action}>
      <BookSwitcher books={books} current={book.key} path="/insurance" />{children}
    </CoverFrame>
  );
  if (!book.canChange) return frame(null, <p>Only the person who keeps these books can see insurance.</p>);

  const tz = await getTz(), today = todayIn(tz);
  const [{ state, policies }, choices, names, { kinds }, { money_policy_remind_days: soonDays }] = await Promise.all([
    policiesOfBook(book), formChoices(book), horseNames(book), coverChoices(), liveNumbers(["money_policy_remind_days"] as const),
  ]);
  if (state !== "ok") return frame(null, <ErrorState title="Insurance didn't load." body="It may be a weak signal. Reload the page to try again." />);
  const add = <PolicySheet barnId={book.barnId} choices={choices} />;
  if (policies.length === 0) {
    return frame(null, <EmptyState icon="shield" title="No policies yet" body="Put in a policy to keep the claim number handy and get a reminder before it ends."><div className="text-left">{add}</div></EmptyState>);
  }
  const { clocks, failed, now } = await openClocks(policies.map((p) => p.id));
  return frame(add, (
    <>
      <ClockList clocks={clocks} failed={failed} now={now} tz={tz} policies={policies} names={names} kinds={kinds} />
      <ul className="grid gap-3" aria-label="Your policies">
        {endingFirst(policies, today).map((p) => <PolicyCard key={p.id} policy={p} horse={p.horseId ? names.get(p.horseId) ?? null : null} kinds={kinds} today={today} soonDays={soonDays} />)}
      </ul>
    </>
  ));
}

export function InsurancePage({ searchParams }: { searchParams: Search }) {
  return <CoverGate>{() => <Policies searchParams={searchParams} />}</CoverGate>;
}
