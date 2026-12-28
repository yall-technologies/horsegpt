import type { Metadata } from "next";
import { HealthHome } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Health tools" };
export default function Page() {
  return <HealthHome />;
}
