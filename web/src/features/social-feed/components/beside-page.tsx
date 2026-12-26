import { EmptyState } from "@core/ui/empty-state";
import { ButtonLink } from "@core/ui/button";
import { FeedFrame } from "./feed-frame";
import { PostResults } from "./post-results";
import { isUuid } from "@/lib/social-core";

/** Posts that put a video beside this one. */
export async function BesidePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]), none = <EmptyState icon="video" title="No videos beside it yet" body="Put your run next to theirs and it shows here." />;
  return (
    <FeedFrame title="Videos put beside it" back={{ href: `/feed/${id}`, label: "The post" }}>
      <ButtonLink href={`/feed/new?beside=${id}`} size="sm" icon="video" className="justify-self-start">Add mine</ButtonLink>
      {isUuid(id) ? <PostResults ask={{ tab: "beside", ref: id }} base={`/feed/${id}/beside`} q={q} what="these posts" empty={none} /> : none}
    </FeedFrame>
  );
}
