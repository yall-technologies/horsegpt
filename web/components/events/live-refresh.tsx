"use client";
import { useRouter } from "next/navigation";
import { useCatchUp } from "@core/net/use-catch-up";

// While a show is live, re-reads the page every 30 seconds, and right away when the signal comes back.
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useCatchUp(() => router.refresh(), seconds);
  return null;
}
