import type { Metadata } from "next";
import Link from "next/link";
import { runOfPost } from "@features/results-standings/server";
import { PostPage } from "@features/social-feed/server";
import { isUuid } from "@/lib/social-core";
import { Icon } from "@core/ui/icons";

export const metadata: Metadata = { title: "Post" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ report?: string; c?: string; sort?: string; only?: string }> };
export default async function OnePostPage({ params, searchParams }: Props) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const run = isUuid(id) ? await runOfPost(id) : null;
  return (
    <PostPage id={id} q={q}>
      {run && <p><Link href={run} className="inline-flex min-h-12 items-center gap-1.5 font-semibold underline"><Icon name="video" size={18} />See this run&apos;s result</Link></p>}
    </PostPage>
  );
}
