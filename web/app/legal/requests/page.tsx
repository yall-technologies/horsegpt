import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalRequestForm } from "@/components/legal-request-form";
import { PublicPage } from "@/components/public-page";
import { PRIVACY_TYPES } from "@/lib/legal/requests";

export const metadata: Metadata = { title: "Privacy and data requests" };

export default async function PrivacyRequests({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const preset = PRIVACY_TYPES.some(([k]) => k === type) ? type : undefined;
  return (
    <PublicPage className="mx-auto max-w-2xl px-4 py-8 grid gap-5">
      <Logo />
      <nav aria-label="Breadcrumb"><Link href="/legal">Legal</Link></nav>
      <h1>Privacy and data requests</h1>
      <p>Ask us to show, fix, hide or delete information about you, or not to sell or share it. You don&rsquo;t need an account. Parents and guardians can ask about their child.</p>
      <p className="text-muted">We email you a code to confirm it&rsquo;s you, then answer within 30 days. See the <Link href="/legal/privacy">Privacy Policy</Link> and <Link href="/legal/state-privacy-rights">US State Privacy Rights</Link>.</p>
      <LegalRequestForm kind="privacy" defaultType={preset} />
    </PublicPage>
  );
}
