import type { Metadata, Viewport } from "next";
import { KeyboardFit } from "@core/ui/keyboard-fit";
import localFont from "next/font/local";
import { headers } from "next/headers";
import "./globals.css";
import { OfflineBanner, PHONE_BANNER_SCRIPT } from "@features/app-shell";
import { ServiceWorkerRegister } from "@features/app-shell";
import { Analytics } from "@features/admin-support";
import { TrackClicks } from "@features/admin-support";
import { LangProvider } from "@core/i18n/client";
import { makeT } from "@core/i18n";
import { getLang, getLook } from "@core/i18n/server";
import { DomTranslate } from "@features/app-shell";

// Inter, served from our own files (no outside font request at build or page load).
const inter = localFont({ src: "./fonts/inter.woff2", weight: "400 700", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "HorseGPT", template: "%s · HorseGPT" },
  description: "Ask about horses, look up pedigrees, and find farms, riders and events. Members join by invite.",
  icons: { icon: "/favicon-32.png", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "HorseGPT", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" }, // older iPhones read only this name
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#111716" }, { color: "#FFFFFF" }],
  width: "device-width", initialScale: 1, interactiveWidget: "resizes-content",
};

// Before the first paint: take look and language from the cookies (pages built ahead of time can't read them).
const PREFS_SCRIPT = `try{var d=document.documentElement,c=document.cookie,m=c.match(/(?:^|; )hg_look=(light|dark|system)/),l=c.match(/(?:^|; )hg_lang=(en|es)/);if(m)d.dataset.look=m[1];if(l)d.lang=l[1]}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, look, head] = await Promise.all([getLang(), getLook(), headers()]);
  const t = makeT(lang);
  return (
    <html lang={lang} data-look={look} className={inter.variable} suppressHydrationWarning>
      <head>
        <script nonce={head.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `${PREFS_SCRIPT};${PHONE_BANNER_SCRIPT}` }} />
      </head>
      <body className="min-h-dvh">
        <LangProvider lang={lang}>
          <a href="#main" className="skip-link btn btn-primary">{t("shell.skip")}</a>
          <OfflineBanner />
          <KeyboardFit />
          {children}
          <ServiceWorkerRegister />
          <DomTranslate />
          <Analytics />
          <TrackClicks />
        </LangProvider>
      </body>
    </html>
  );
}
