import type { Metadata } from "next";
import { InsurancePage } from "@features/money/server";

export const metadata: Metadata = { title: "Insurance" };

export default function Page(props: { searchParams: Promise<{ book?: string }> }) {
  return <InsurancePage {...props} />;
}
