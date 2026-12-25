import { ButtonLink, EmptyState, PageHeader, ReportBlock, Tabs } from "@core/ui";
import { loadFeed, type FeedTab } from "../services/load-feed";

type FeedPageProps = {
  searchParams?: Promise<{ tab?: string; show?: string }>;
};

const ZERO_POSTS = 0;

function resolveTab(raw?: string): FeedTab {
  if (raw === "following") return "following";
  if (raw === "discover") return "discover";
  return "all";
}

export async function FeedPage({ searchParams }: FeedPageProps = {}) {
  const params = searchParams ? await searchParams : {};
  const tab = resolveTab(params.tab ?? params.show);
  const posts = await loadFeed(tab);

  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader
        title="Corral"
        sub="Posts from the people, horses and farms you follow, and others you might like."
        action={<ButtonLink href="/corral/new" variant="primary">New post</ButtonLink>}
      />
      <p className="flex flex-wrap gap-3">
        <ButtonLink href="/corral/groups">Groups</ButtonLink>
        <ButtonLink href="/corral/live">Live and Meet</ButtonLink>
        <ButtonLink href="/corral">Refresh</ButtonLink>
      </p>
      <Tabs
        label="Which posts to show"
        current={tab}
        items={[
          { key: "all", label: "All", href: "/corral" },
          { key: "following", label: "Following", href: "/corral?tab=following" },
          { key: "discover", label: "Discover", href: "/corral?tab=discover" },
        ]}
      />
      {posts.length === ZERO_POSTS ? (
        <EmptyState
          title="No posts yet"
          body="Share a photo, a video, or a barn note as yourself or one of your managed pages."
          action={{ label: "Write a post", href: "/corral/new" }}
        />
      ) : (
        <ul className="grid gap-3">
          {posts.map((post) => {
            const taggedCount = (post.tagged_entity_uuids ?? []).length;
            return (
              <li key={post.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                  {post.posted_as_kind ? (
                    <span className="rounded-full border border-line bg-soft px-2 py-0.5 text-ink">
                      Posted as {post.posted_as_kind}
                    </span>
                  ) : null}
                  {post.explainChip ? (
                    <span className="rounded-full border border-line px-2 py-0.5">
                      {post.explainChip}
                    </span>
                  ) : null}
                  {taggedCount > ZERO_POSTS ? (
                    <span>Tagged {taggedCount}</span>
                  ) : null}
                </div>
                <p data-no-translate>{post.body}</p>
                <ReportBlock targetHref={`/corral#${post.id}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
