import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { FeedFrame } from "./feed-frame";
import { PostResults } from "./post-results";

/** Businesses, people and things members say they recommend. */
export async function RecommendedPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  return (
    <FeedFrame title="What members recommend" sub="Vets, farriers, trainers, haulers and gear, from posts you can see." back={{ href: "/feed/explore", label: "Explore" }}>
      <ButtonLink href="/feed/new?text=Who%20do%20you%20recommend%20for%20" size="sm" icon="help" className="justify-self-start">Ask for a recommendation</ButtonLink>
      <PostResults ask={{ tab: "recommend" }} base="/feed/recommended" q={await searchParams} what="these posts" empty={<EmptyState icon="thumbUp" title="No recommendations yet" body="Write a post, tag the business, and tick I recommend what I tagged under More for this post." action={{ label: "Recommend somebody", href: "/feed/new" }} />} />
    </FeedFrame>
  );
}
