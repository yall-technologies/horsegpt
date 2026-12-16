import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { QrCode } from "@/components/events/qr";
import { PageHeader } from "@/components/ui";
import { PrintButton } from "./print-button";

// The member's HorseGPT ID card: name, member number and a QR code to their member page. Show it at a show office,
// a barn or an event check-in; staff scan it to open the member's page (signed-in HorseGPT members only).
export const metadata: Metadata = { title: "My member card" };

export default async function MemberCardPage() {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/account/card");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "horsegpt.com";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const url = `${proto}://${host}/members/${me.handle}`;
  const name = `${me.firstName} ${me.lastName}`.trim();
  return (
    <div className="mx-auto grid max-w-[520px] gap-4">
      <PageHeader title="My member card" sub="Show it at a show office, barn or event check-in. Scanning the code opens your member page." />
      <section aria-label="Member card" className="grid justify-items-center gap-3 rounded-[20px] border-2 border-teal bg-card p-6 text-center shadow-sm print:shadow-none">
        <p className="text-[14px] font-semibold uppercase tracking-wide text-teal-dark">HorseGPT member</p>
        <p className="text-[26px] font-bold leading-tight">{name}</p>
        <p className="num text-[18px]">Member no. {me.memberNo}</p>
        <p className="text-muted">@{me.handle}</p>
        <QrCode text={url} label={`QR code for ${name}'s member page`} size={220} />
        <p className="text-[14px] text-muted">Valid while your account is active. Only signed-in members can open the page it links to.</p>
      </section>
      <div className="flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <Link href={`/members/${me.handle}`} className="btn btn-secondary">Open my member page</Link>
        <Link href="/account" className="btn btn-ghost">Back to account</Link>
      </div>
    </div>
  );
}
