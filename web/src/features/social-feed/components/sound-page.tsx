import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { getPost } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { mayReuse } from "../domain/reuse";
import { FeedFrame } from "./feed-frame";
import { PostResults } from "./post-results";

/** Every post that uses one sound. */
export async function SoundPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]), post = isUuid(id) ? (await getPost(id)).rows[0] : undefined;
  const none = <EmptyState icon="speaker" title="That sound isn't here" body="The post it came from was deleted, or isn't shared with you." action={{ label: "Back to the feed", href: "/feed" }} />;
  if (!post?.more.sound_url && post?.more.file?.kind !== "sound") return <FeedFrame>{none}</FeedFrame>;
  const url = post.more.sound_url ?? post.more.file?.url;
  return (
    <FeedFrame title={`Sound from ${post.author_name}`}>
      {url && <audio src={url} controls className="w-full" aria-label={`Sound from ${post.author_name}`} />}
      {mayReuse(post) && <ButtonLink href={`/feed/new?sound=${id}`} variant="primary" icon="plus" className="justify-self-start">Use this sound</ButtonLink>}
      <PostResults ask={{ tab: "sound", ref: id }} base={`/feed/sound/${id}`} q={q} what="these posts" empty={none} />
    </FeedFrame>
  );
}
