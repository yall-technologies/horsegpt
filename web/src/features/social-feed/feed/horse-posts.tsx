import { EmptyState } from "@core/ui";
import { listHorsePosts } from "./social-data";
import { PostCard } from "../posts/post-card";
import { HorseHideButton } from "../posts/horse-hide-button";
import { LoadFailed } from "../posts/states";

// SO-13: posts that tag this horse, for My Horses' horse page (rendered through Corral's server door).
// The owner sees a "Hide from this horse's page" button under each post.
export async function HorsePosts({ animalId, owner, href }: { animalId: string; owner: boolean; href: string }) {
  const list = await listHorsePosts(animalId);
  if (list.state === "missing") return null;
  if (list.state === "error") return <LoadFailed what="posts about this horse" href={href} />;
  if (list.rows.length === 0) return <EmptyState icon="newsfeed" title="No posts about this horse yet" body="When someone tags this horse in a post, it shows here." />;
  const now = new Date();
  return (
    <ul className="grid gap-4" aria-label="Posts about this horse">
      {list.rows.map((p) => (
        <li key={p.id} className="grid gap-2">
          <PostCard post={p} now={now} />
          {owner && <HorseHideButton postId={p.id} animalId={animalId} />}
        </li>
      ))}
    </ul>
  );
}
