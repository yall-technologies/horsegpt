import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalRequestForm } from "@/components/legal-request-form";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Correct a record" };
export const dynamic = "force-dynamic";

export default function Corrections() {
  return (
    <PublicPage className="mx-auto max-w-2xl px-4 py-8 grid gap-5">
      <Logo />
      <nav aria-label="Breadcrumb"><Link href="/legal">Legal</Link></nav>
      <h1>Correct or dispute a record</h1>
      <p>Tell us when a result, horse, pedigree or person on HorseGPT is wrong, or when a record isn&rsquo;t real. Anyone can send one; people named on the record can&rsquo;t decide it.</p>
      <p className="text-muted">How records are checked, disputed and appealed: <Link href="/legal/community-records">Community Records and Corrections</Link>. The association&rsquo;s or producer&rsquo;s official record always wins.</p>
      <LegalRequestForm kind="correction" />
    </PublicPage>
  );
}
