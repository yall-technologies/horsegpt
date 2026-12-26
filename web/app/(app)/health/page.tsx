import type { Metadata } from "next";
import { HealthHome } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Horse Health" };
export default function Page() {
  return <HealthHome />;
}
