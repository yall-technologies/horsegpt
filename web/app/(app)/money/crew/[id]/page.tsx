import type { Metadata } from "next";
import { CrewPersonPage } from "@features/money/server";

export const metadata: Metadata = { title: "Crew pay" };

export default function Page(props: { params: Promise<{ id: string }>; searchParams: Promise<{ book?: string }> }) {
  return <CrewPersonPage {...props} />;
}
