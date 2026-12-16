import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { OfflineBanner } from "@/components/offline-banner";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { Analytics } from "@/components/analytics";

// Inter, served from our own files (no outside font request at build or page load).
const inter = localFont({ src: "./fonts/inter.woff2", weight: "400 700", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "HorseGPT", template: "%s · HorseGPT" },
  description: "Ask about horses, look up pedigrees, and find farms, riders and events. Members join by invite.",
  icons: { icon: "/favicon-32.png", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "HorseGPT", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" }, // older iPhones read only this name
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh">
        <a href="#main" className="skip-link btn btn-primary">Skip to content</a>
        <OfflineBanner />
        {children}
        <ServiceWorkerRegister />
        <Analytics />
      </body>
    </html>
  );
}
