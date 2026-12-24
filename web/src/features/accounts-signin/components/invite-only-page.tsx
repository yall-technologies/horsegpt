import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { signOut } from "../actions/sign-out";
import { KeptInvite } from "./kept-invite";
import { WaitlistForm } from "./waitlist-form";

// Invite-only public door plus waitlist. Testers who are not on the list still land here.
export function InviteOnlyPage() {
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-6">
      <Logo />
      <section className="grid gap-3">
        <h1>HorseGPT is invite-only</h1>
        <KeptInvite />
        <p>Ask a member for their /join/@username link, or join the waitlist and we will send a house code when a seat opens.</p>
        <WaitlistForm />
        <form action={signOut}>
          <button className="btn btn-primary min-h-14 md:min-h-12">Sign out</button>
        </form>
      </section>
    </PublicPage>
  );
}
