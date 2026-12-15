import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper mt-8">
      <nav aria-label="Footer" className="mx-auto max-w-5xl px-3 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link href="/help" className="inline-flex min-h-11 items-center">Help</Link>
        <Link href="/privacy" className="inline-flex min-h-11 items-center">Privacy</Link>
        <a href="mailto:support@horsegpt.com" className="inline-flex min-h-11 items-center">support@horsegpt.com</a>
      </nav>
    </footer>
  );
}
