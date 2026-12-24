import type { Metadata } from "next";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";

export const metadata: Metadata = { title: "HorseGPT is having trouble", robots: { index: false } };
export const dynamic = "force-static";

// proxy.ts shows this at the address the member asked for, so "Try again" opens that same page.
export default function TroublePage() {
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-6">
      <Logo />
      <section className="grid gap-3">
        <h1>HorseGPT is having trouble</h1>
        <p>This is on our side, not your phone. You&rsquo;re still signed in, and what you saved is safe.</p>
        <p className="text-muted">Give it a minute, then try again. If it keeps happening, write to support@horsegpt.com.</p>
        <form method="get" className="justify-self-start"><button type="submit" className="btn btn-primary">Try again</button></form>
      </section>
    </PublicPage>
  );
}
