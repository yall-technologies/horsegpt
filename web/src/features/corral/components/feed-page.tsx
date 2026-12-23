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
        action={<ButtonLink href="/corral/new" variant="primary" size="sm">New post</ButtonLink>}
      />
      <p className="flex gap-2">
        <ButtonLink href="/corral/groups" size="sm">Groups</ButtonLink>
        <ButtonLink href="/corral/live" size="sm">Live and Meet</ButtonLink>
      </p>
      <Tabs
        label="Which posts"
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
          body="Share a photo, a video or a barn note."
          action={{ label: "Write a post", href: "/corral/new" }}
        />
      ) : (
        <ul className="grid gap-3">
          {posts.map((post) => {
            const taggedCount = (post.tagged_entity_uuids ?? []).length;
            return (
              <li key={post.id} className="grid gap-2 rounded-[16px] bg-card p-4">
                <p className="text-[13px] text-muted">
                  {[post.posted_as_kind && `Posted by a ${post.posted_as_kind}`, taggedCount > ZERO_POSTS && `${taggedCount} tagged`].filter(Boolean).join(" · ")}
                </p>
                <p>{post.body}</p>
                <ReportBlock targetHref={`/corral#${post.id}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
