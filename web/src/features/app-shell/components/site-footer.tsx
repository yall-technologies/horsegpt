import Link from "next/link";

// Public footer: company and support address only (never a person's name).
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-side">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-[14px]">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
          <Link href="/help" className="inline-flex min-h-11 items-center">Help</Link>
          <Link href="/status" className="inline-flex min-h-11 items-center">Status</Link>
          <Link href="/legal" className="inline-flex min-h-11 items-center">Legal</Link>
          <Link href="/legal/terms" className="inline-flex min-h-11 items-center">Terms</Link>
          <Link href="/legal/privacy" className="inline-flex min-h-11 items-center">Privacy</Link>
          <Link href="/legal/requests?type=do_not_sell" className="inline-flex min-h-11 items-center">Your privacy choices</Link>
          <a href="mailto:support@horsegpt.com" className="inline-flex min-h-11 items-center">support@horsegpt.com</a>
        </nav>
        <p className="text-muted">© {new Date().getFullYear()} Yall Technologies LLC</p>
      </div>
    </footer>
  );
}
