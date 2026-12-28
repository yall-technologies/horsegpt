import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";

/** A filmed run in the ride log. Its time, who sees it and its comments are on the run's own page, so they are not offered twice. */
export function FilmedRunCard({ logId }: { logId: string }) {
  return (
    <Card className="grid gap-3">
      <h2>This is a filmed run</h2>
      <p>Its video, times, comments and who can see it are on its own page.</p>
      <div><ButtonLink href={`/video/${logId}`} variant="primary" icon="video">Open the run</ButtonLink></div>
    </Card>
  );
}
