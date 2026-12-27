import type { Metadata } from "next";
import { CrewPage } from "@features/money/server";

export const metadata: Metadata = { title: "Crew pay" };

export default function Page(props: { searchParams: Promise<{ book?: string }> }) {
  return <CrewPage {...props} />;
}
