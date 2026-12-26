import type { Metadata } from "next";
import { runToFilm } from "@features/results-standings/server";
import { ComposePage } from "@features/social-feed/server";

export const metadata: Metadata = { title: "New post" };

export default async function NewPostPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return <ComposePage q={q} run={await runToFilm(q.run)} />;
}
