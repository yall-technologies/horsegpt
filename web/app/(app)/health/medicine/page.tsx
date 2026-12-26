import type { Metadata } from "next";
import { MedicinePage } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Medicine" };
export default function Page() {
  return <MedicinePage />;
}
