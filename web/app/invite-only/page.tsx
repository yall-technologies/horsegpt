import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { signOut } from "@/app/sign-in/actions";

export const metadata: Metadata = { title: "This test is invite-only" };

// Shown to anyone who signs in to a private test build (TESTER_MODE=1) without being on the tester list.
export default function InviteOnlyPage() {
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-6">
      <Logo />
      <section className="grid gap-3">
        <h1>This test is invite-only</h1>
        <p>This version of HorseGPT is a private test for a small group of riders. Your account isn&rsquo;t on the test list, so there&rsquo;s nothing to see here yet.</p>
        <p>If you were asked to test, sign out and sign in with the email or cell number you gave us. Still stuck? Write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
        <form action={signOut}>
          <button className="btn btn-primary min-h-14 md:min-h-12">Sign out</button>
        </form>
      </section>
    </PublicPage>
  );
}
