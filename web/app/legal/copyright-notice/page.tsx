import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalRequestForm } from "@/components/legal-request-form";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Send a copyright notice" };
export const dynamic = "force-dynamic";

export default function CopyrightNotice() {
  return (
    <PublicPage className="mx-auto max-w-2xl px-4 py-8 grid gap-5">
      <Logo />
      <nav aria-label="Breadcrumb"><Link href="/legal">Legal</Link></nav>
      <h1>Send a copyright notice</h1>
      <p>Use this form if something on HorseGPT copies your work without permission. It asks for everything a DMCA notice needs. Read the <Link href="/legal/copyright">Copyright and DMCA Policy</Link> first.</p>
      <p className="text-muted">Sending a notice you know is false can make you liable for damages.</p>
      <LegalRequestForm kind="copyright" />
    </PublicPage>
  );
}
