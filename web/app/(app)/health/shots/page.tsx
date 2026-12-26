import type { Metadata } from "next";
import { ShotsPage } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Vaccines, deworming and Coggins" };
export default function Page() {
  return <ShotsPage />;
}
