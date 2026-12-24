import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@core/ui/logo";
import { getMe } from "@core/supabase/server";
import { PublicPage } from "@features/app-shell";

export default async function Home() {
  if (await getMe()) redirect("/chat");
  return (
    <PublicPage className="mx-auto max-w-xl px-4 py-10 grid gap-8">
      <Logo />
      <section className="grid gap-4">
        <h1>Ask about any horse. Look up pedigrees. Find farms, riders and events.</h1>
        <p className="text-muted">
          HorseGPT is for members only. You join with a personal invite link from someone who is already a member.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sign-in" className="btn btn-primary">Sign in</Link>
          <Link href="/invite-only" className="btn btn-secondary">Join the waitlist</Link>
        </div>
      </section>
      <section className="panel p-5 grid gap-2">
        <h2>Got an invite?</h2>
        <p>Open the link from your text or email. It takes you straight to your sign-up page and works once.</p>
        <p className="text-muted">No invite yet? Ask a member to send you one from their Invite page.</p>
      </section>
    </PublicPage>
  );
}
