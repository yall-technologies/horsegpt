import type { Metadata } from "next";
import { FindPage } from "@features/directory-services/server";
import { DirectoryChips } from "@features/horsepages/server";

export const metadata: Metadata = { title: "Find a pro" };

export default async function DirectoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  return (
    <>
      {q ? <DirectoryChips q={q} /> : null}
      <FindPage searchParams={Promise.resolve(sp)} />
    </>
  );
}
