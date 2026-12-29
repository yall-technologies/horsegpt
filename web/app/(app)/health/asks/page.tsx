import type { Metadata } from "next";
import { AsksPage } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Asks to see health records" };
export default function Page() {
  return <AsksPage />;
}
