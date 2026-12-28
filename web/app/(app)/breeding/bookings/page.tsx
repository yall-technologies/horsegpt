import type { Metadata } from "next";
import { DeskBookingsScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Booking requests" };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ stallion?: string; state?: string }> }) {
  const { stallion, state } = await searchParams;
  return <DeskBookingsScreen stallion={stallion} state={state} />;
}
