import Link from "next/link";
import { Icon } from "@core/ui";
import type { MyPlan } from "../domain/my-plan";

/** On every screen while a plan payment is failing: what happened, by when to fix it, and where. Only for the person who pays. */
export function PaymentNotice({ plan }: { plan: MyPlan | null }) {
  if (plan?.source !== "subscription" || plan.status !== "past_due" || !plan.grace_until) return null;
  const by = new Date(plan.grace_until).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  return (
    <p role="status" data-testid="payment-notice" className="mb-4 flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-3 text-[15.5px]">
      <Icon name="alert" className="mt-0.5 shrink-0 text-gold-ink" />
      <span className="min-w-0">Your {plan.plan_name} payment didn&rsquo;t go through. Your plan keeps working until {by}.{" "}
        <Link href="/plans" className="font-semibold text-teal-dark underline underline-offset-4">Update your card</Link></span>
    </p>
  );
}
