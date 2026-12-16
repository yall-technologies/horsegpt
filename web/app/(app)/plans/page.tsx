import Link from "next/link";
import type { Metadata } from "next";
import { getMyPlan } from "@/lib/data/plans";
import { PlanPicker, type Plan } from "@/components/plans/plan-picker";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Plans" };

const PLANS: Plan[] = [
  { key: "free", name: "Free", price: "$0", per: null, short: "3 questions a day", features: ["3 questions a day", "HorseGPT Fast"] },
  { key: "starter", name: "Starter", price: "$8", per: "/month", short: "More questions a day than Free", features: ["More questions a day than Free", "HorseGPT Fast", "Horse lookups"] },
  { key: "plus", name: "Plus", price: "$20", per: "/month", short: "More questions a day than Starter", recommended: true,
    features: ["More questions a day than Starter", "HorseGPT Deep, the deeper model", "Horse lookups and pedigree", "Projects and files"] },
  { key: "pro", name: "Pro", price: "$100", per: "/month", short: "More questions a day than Plus", features: ["More questions a day than Plus", "HorseGPT Deep", "Horse lookups and pedigree", "Projects and files"] },
  { key: "max", name: "Max", price: "$200", per: "/month", short: "The most questions a day", features: ["The most questions a day", "HorseGPT Deep", "Horse lookups and pedigree", "Projects and files"] },
  { key: "business", name: "Business", price: "Per seat", per: "price to be set", short: "Everything in Plus for each person", features: ["Everything in Plus for each person", "Team seats you manage", "Shared projects for your barn"] },
];

export default async function PlansPage() {
  const current = await getMyPlan();
  const name = PLANS.find((p) => p.key === current)?.name ?? "Free";
  return (
    <div className="mx-auto grid max-w-[1032px] gap-2">
      <PageHeader title="Choose a plan" sub={<>You&rsquo;re on {name}. Paid plans open soon; nothing is charged today.</>} />
      <PlanPicker plans={PLANS} current={current} />
      <p className="mt-4 text-[15px] text-muted">Your own horses, records and files stay yours to open and download on every plan, including Free.</p>
      <p className="text-[15px]">Running an association, show or breed registry? <Link href="/business" className="underline">HorseGPT for your business</Link></p>
    </div>
  );
}
