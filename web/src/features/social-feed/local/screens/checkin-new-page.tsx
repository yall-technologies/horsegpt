import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { CAP_NAME } from "../../config/caps";
import { socialSwitch } from "../../config/switches";
import { isUuid } from "../../domain/social-core";
import { CheckinForm } from "../local-forms";

export const checkinNewMetadata: Metadata = { title: "Check in" };

// W36: check in at a spot, or at an event or page (other apps link here with ?event= or ?page= and &name=).
export async function CheckinNewScreen({ searchParams }: { searchParams: Promise<{ event?: string; page?: string; name?: string }> }) {
  const sp = await searchParams;
  if (!(await socialSwitch("social_checkins"))) return <EmptyState icon="search" title="Check-ins are switched off" body="Nothing was lost." action={{ label: "Back to Local", href: "/local" }} />;
  const name = (sp.name ?? "").slice(0, CAP_NAME);
  const place = sp.event && isUuid(sp.event) ? { kind: "event" as const, id: sp.event, name } : sp.page && isUuid(sp.page) ? { kind: "profile" as const, id: sp.page, name } : undefined;
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <Link href="/local" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Local</Link>
      <PageHeader title="Check in" sub="Show people where you are. Everyone sees it unless you pick otherwise." />
      <CheckinForm {...(place ? { place } : {})} />
    </div>
  );
}
