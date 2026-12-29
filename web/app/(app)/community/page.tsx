import type { Metadata } from "next";
import Link from "next/link";
import { appSwitch } from "@core/switches/app-switch";
import { Icon, PageHeader, type IconName } from "@core/ui";

export const metadata: Metadata = { title: "Community" };

const PLACES: { href: string; title: string; body: string; icon: IconName }[] = [
  { href: "/community/fundraisers", title: "Fundraisers", body: "Farms, rescues and clubs raising money for hay, vet bills and more. Give in a few taps.", icon: "heart" },
  { href: "/jobs", title: "Jobs board", body: "Horse jobs and working-student spots. Save the ones you like and reply to the poster.", icon: "ribbon" },
  { href: "/community/rescue", title: "Rescue and rehoming", body: "Horses looking for a new home, from rescues and from owners. Ask about one.", icon: "horse" },
  { href: "/meet", title: "Meet horse people", body: "Find riding buddies, hauling partners and barn friends near you. Adults can also opt in to dating.", icon: "profiles" },
  { href: "/fan", title: "Fan judging and fantasy", body: "Score the runs yourself and see how you compare, or pick a fantasy stable for the next show.", icon: "flag" },
];

// The community hub: one card per place.
export default async function CommunityPage() {
  const places = (await appSwitch("app_meet")) ? PLACES : PLACES.filter((p) => p.href !== "/meet");
  return (
    <>
      <PageHeader title="Community" sub="Help out, find work, rehome a horse, meet people and play along at shows." />
      <ul className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {places.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline transition-colors hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={p.icon} size={24} /></span>
              <span className="grid min-w-0 gap-1">
                <span className="text-[17.5px] font-bold">{p.title}</span>
                <span className="text-[15px] text-muted">{p.body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
