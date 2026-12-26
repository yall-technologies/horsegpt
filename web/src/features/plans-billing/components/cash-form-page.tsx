import "server-only";
import type { ReactNode } from "react";
import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { money } from "../domain/cash-money";
import type { CashPerson } from "../domain/cash-types";
import { cashError } from "../domain/cash-words";
import { cashPerson } from "../services/cash-person";
import { openCash } from "../services/open-cash";
import { CashClosed } from "./cash-closed";
import { CashOneForm } from "./cash-one-form";
import { CashSplitForm } from "./cash-split-form";

type Props = { searchParams: Promise<{ to?: string }> };

function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="max-w-xl">
      <p className="mb-2"><Link href="/wallet" className="inline-flex min-h-11 items-center">Back to Yalls Cash</Link></p>
      <PageHeader title={title} sub={sub} />
      {children}
    </div>
  );
}

/** Says up front when the person on the link can't be asked or paid, instead of after the form is filled in. */
function blocked(to: string | undefined, person: CashPerson | null, answer: string | undefined, age: number): string | null {
  if (!to || answer === "ok") return null;
  if (!person) return cashError("HG_NO_MEMBER");
  const code = { self: "HG_SELF", youth_rule: "HG_YOUTH_RULE", too_young: `HG_TOO_YOUNG: ${age}` }[answer ?? ""] ?? "HG_NO_MEMBER";
  return cashError(code);
}

export async function CashRequestPage({ searchParams }: Props) {
  const { to } = await searchParams;
  const { cash, off } = await openCash();
  if (!cash) return <CashClosed off={off} />;
  const person = await cashPerson(to);
  const no = blocked(to, person, person?.can_ask, cash.send_age);
  return (
    <Shell title="Ask for money" sub={`They can say no. A request stays open for ${cash.request_days} days.`}>
      {no && <p role="alert" className="error-box mb-4">{no}</p>}
      <CashOneForm way="request" to={no ? null : person} mostCents={cash.request_max_cents} noteLetters={cash.note_letters} />
    </Shell>
  );
}

export async function CashSplitPage() {
  const { cash, off } = await openCash();
  if (!cash) return <CashClosed off={off} />;
  return (
    <Shell title="Split a bill" sub={`Each person is asked for their own share. The most for one person is ${money(cash.request_max_cents)}.`}>
      <CashSplitForm mostPeople={cash.split_people} noteLetters={cash.note_letters} />
    </Shell>
  );
}

export async function CashSendPage({ searchParams }: Props) {
  const { to } = await searchParams;
  const { cash, off } = await openCash();
  if (!cash) return <CashClosed off={off} />;
  const ask = { label: "Ask for money instead", href: to ? `/wallet/request?${new URLSearchParams({ to })}` : "/wallet/request" };
  const why = !cash.money_on ? { title: "Sending isn't turned on yet", body: "You can't send money from here yet. You can ask for money and split bills now." }
    : !cash.old_enough ? { title: "Not yet", body: `You have to be ${cash.send_age} or older to send money.` }
    : !cash.set_up ? { title: "Your wallet isn't set up yet", body: "It has to be set up to hold money before you can send any." } : null;
  if (why) return <Shell title="Send money" sub="Pay another member."><EmptyState icon="wallet" title={why.title} body={why.body} action={ask} /></Shell>;
  const person = await cashPerson(to);
  const no = blocked(to, person, person?.can_send, cash.send_age);
  return (
    <Shell title="Send money" sub={`You have ${money(cash.balance_cents)} to send.`}>
      {no && <p role="alert" className="error-box mb-4">{no}</p>}
      <CashOneForm way="send" to={no ? null : person} mostCents={cash.send_max_cents} noteLetters={cash.note_letters} />
    </Shell>
  );
}
