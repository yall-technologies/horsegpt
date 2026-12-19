"use client";
import { HorsesError } from "@features/my-horses";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <HorsesError what="the people on this horse" reset={reset} />;
}
