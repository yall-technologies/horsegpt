import type { Metadata } from "next";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";

export const metadata: Metadata = { title: "No signal" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-6">
      <Logo />
      <section className="grid gap-3">
        <h1>No signal right now</h1>
        <p>This page needs the internet, and your phone isn&rsquo;t connected. Your chats and pages are safe.</p>
        <p className="text-muted">Move to a spot with signal or turn on Wi-Fi, then try again.</p>
        {/* A plain form, so "Try again" is a full page load on purpose: offline, an in-app link can't fetch the next page. */}
        <form action="/chat" method="get" className="justify-self-start"><button type="submit" className="btn btn-primary">Try again</button></form>
      </section>
    </PublicPage>
  );
}
