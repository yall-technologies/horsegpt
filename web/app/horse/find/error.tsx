"use client";
import { HorsesError } from "@features/my-horses";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <HorsesError what="horse search" reset={reset} />;
}
