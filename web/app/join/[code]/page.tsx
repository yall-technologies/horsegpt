import type { Metadata } from "next";
import { JoinPage } from "@features/accounts-signin/server";

// The card people see when an invite link is texted or posted.
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const code = decodeURIComponent((await params).code);
  const from = code.startsWith("@") ? `&handle=${encodeURIComponent(code)}` : "";
  const title = "Join HorseGPT";
  return { title: "Join", openGraph: { title, images: [`/api/og?title=${encodeURIComponent(title)}&sub=${encodeURIComponent("You're invited")}${from}`] } };
}
export default JoinPage;
