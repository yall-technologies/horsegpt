import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalRequestForm } from "@/components/legal-request-form";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Accounts for riders under 13" };
export const dynamic = "force-dynamic";

export default function ParentAccounts() {
  return (
    <PublicPage className="mx-auto max-w-2xl px-4 py-8 grid gap-5">
      <Logo />
      <nav aria-label="Breadcrumb"><Link href="/legal">Legal</Link></nav>
      <p className="notice font-semibold">Draft, pending attorney review.</p>
      <h1>Accounts for riders under 13</h1>
      <p>Riders under 13 use HorseGPT through an account a parent or guardian sets up and manages. The law (COPPA) asks us to get a parent&rsquo;s permission before we collect anything from a child under 13.</p>
      <section className="grid gap-2" aria-labelledby="how">
        <h2 id="how">How it works</h2>
        <ol className="list-decimal pl-6 grid gap-1">
          <li>You, the parent or guardian, send the form below. We only ask your name, your email and your child&rsquo;s first name.</li>
          <li>We email you to confirm it&rsquo;s you, then send you the steps to give permission.</li>
          <li>You make your own account, then add your child&rsquo;s profile from it and choose what is shared.</li>
          <li>You can see, change or delete your child&rsquo;s account at any time, and take back permission, which deletes it.</li>
        </ol>
      </section>
      <p className="text-muted">Riders 13 to 17 can make their own account with an invite. Details: <Link href="/legal/age-and-parents">Age and Parental Consent</Link>.</p>
      <LegalRequestForm kind="parent" />
    </PublicPage>
  );
}
