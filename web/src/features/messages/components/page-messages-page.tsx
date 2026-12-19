import type { Metadata } from "next";
import { EmptyState } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { pageCounts } from "../services/page-counts";
import { pageName } from "../services/page-name";
import { PageFollowerView } from "./page-follower-view";
import { PageTeamView } from "./page-team-view";

export const pageMessagesMetadata: Metadata = { title: "Page messages" };

// /messages/p/[page]: the page team runs its channel and inbox (M08); everyone else reads updates and replies (M10).
export async function PageMessagesPage({ params, searchParams }: { params: Promise<{ page: string }>; searchParams: Promise<{ tab?: string; suggested?: string }> }) {
  const { page } = await params;
  const p = isUuid(page) ? await pageName(page) : null;
  if (!p) return <div className="mx-auto max-w-[760px]"><EmptyState icon="envelope" title="This page isn't here" body="It may have been removed." action={{ label: "Back to messages", href: "/messages" }} /></div>;
  const counts = (await pageCounts(page)).rows[0];
  const sp = await searchParams;
  if (!counts) return <PageFollowerView page={page} name={p.name} suggested={sp.suggested} />;
  const tab = sp.tab === "inbox" ? "inbox" : "channel";
  return <PageTeamView page={page} name={p.name} counts={counts} tab={tab} />;
}
