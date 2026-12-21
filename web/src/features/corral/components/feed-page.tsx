import { ButtonLink, EmptyState, PageHeader, ReportBlock } from "@core/ui";
import { loadFeed } from "../services/load-feed";

export async function FeedPage() {
  const posts = await loadFeed();
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="Corral" sub="Posts, groups and horse people. Live and Meet stay 18 plus."
        action={<ButtonLink href="/corral/new" variant="primary">New post</ButtonLink>} />
      <p className="flex flex-wrap gap-3">
        <ButtonLink href="/corral/groups">Groups</ButtonLink>
        <ButtonLink href="/corral/live">Live and Meet</ButtonLink>
        <ButtonLink href="/corral">Refresh</ButtonLink>
      </p>
      {posts.length === 0 ? (
        <EmptyState title="No posts yet" body="Share a photo, a video or a barn note." action={{ label: "Write a post", href: "/corral/new" }} />
      ) : (
        <ul className="grid gap-3">
          {posts.map((p) => (
            <li key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <p>{p.body}</p>
              <ReportBlock targetHref={`/corral#${p.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
