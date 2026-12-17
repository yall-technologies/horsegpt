import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";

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
        {/* A full page load on purpose: offline, an in-app link can't fetch the next page. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/chat" className="btn btn-primary justify-self-start">Try again</a>
      </section>
    </PublicPage>
  );
}
