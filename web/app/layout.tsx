import type { Metadata, Viewport } from "next";
import "./globals.css";
import { OfflineBanner } from "@/components/offline-banner";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: { default: "HorseGPT", template: "%s · HorseGPT" },
  description: "Ask about horses, look up pedigrees, and find farms, riders and events. Members join by invite.",
  icons: { icon: "/favicon-32.png", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "HorseGPT", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" }, // older iPhones read only this name
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#FBF7EE", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a href="#main" className="skip-link btn btn-primary">Skip to content</a>
        <OfflineBanner />
        {children}
        <SiteFooter />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
