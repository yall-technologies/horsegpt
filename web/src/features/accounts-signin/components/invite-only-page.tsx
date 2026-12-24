import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { signOut } from "../actions/sign-out";
import { WaitlistForm } from "./waitlist-form";

// Invite-only public door plus waitlist. Testers who are not on the list still land here.
export async function InviteOnlyPage() {
  const me = await getMe();
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-6">
      <Logo />
      <section className="grid gap-3">
        <h1>HorseGPT is invite-only</h1>
        <p>Ask a member for their invite link, or join the waitlist and we will write to you when a seat opens.</p>
        <WaitlistForm />
        {me ? (
          <form action={signOut}><button className="btn btn-secondary min-h-14 md:min-h-12">Sign out</button></form>
        ) : <p>Already a member? <Link href="/sign-in" className="tap-link">Sign in</Link></p>}
      </section>
    </PublicPage>
  );
}
