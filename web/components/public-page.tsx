import { CookieNotice } from "@/components/cookie-notice";
import { SiteFooter } from "@/components/site-footer";

// Frame for pages anyone can open (home, sign in, join, help, privacy): one centered column and the footer.
export function PublicPage({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-main">
      <main id="main" className={`w-full flex-1 content-start ${className ?? ""}`}>{children}</main>
      <CookieNotice />
      <SiteFooter />
    </div>
  );
}
