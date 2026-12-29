import Link from "next/link";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { HelpCenter } from "@features/admin-support";
import { HELP_ARTICLES, HELP_GROUPS, matchArticles } from "@core/help";

// Public help center. The articles live in core/help, where the AI chat reads them too.
export function HelpPage() {
  const articles = matchArticles("help", HELP_ARTICLES, HELP_ARTICLES.length);
  return (
    <PublicPage className="mx-auto grid max-w-3xl gap-6 px-4 py-8">
      <Logo />
      <div>
        <h1>Help</h1>
        <p className="mt-1 text-muted">Short answers about HorseGPT. Can&rsquo;t find it? A person answers within 2 business days.</p>
      </div>
      <HelpCenter articles={articles.length ? articles : HELP_ARTICLES} groups={HELP_GROUPS} />
      <section className="grid gap-2 rounded-[16px] border border-line bg-side p-5" aria-labelledby="contact-h">
        <h2 id="contact-h">Still stuck?</h2>
        <p>Signed in? Use <Link href="/support/new">Contact support</Link> and you&rsquo;ll see our reply in the app. Or email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> and tell us what you tried and what happened.</p>
        <p>Phone app links: <a href="/.well-known/apple-app-site-association">Apple</a> and <a href="/.well-known/assetlinks.json">Android</a>.</p>
      </section>
    </PublicPage>
  );
}
