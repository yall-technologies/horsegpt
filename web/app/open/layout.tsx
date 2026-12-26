import { PublicPage } from "@features/app-shell";

// Pages somebody without an account may open from a shared link.
export default function OpenLayout({ children }: { children: React.ReactNode }) {
  return <PublicPage className="mx-auto grid max-w-[800px] gap-5 p-4 md:py-8">{children}</PublicPage>;
}
