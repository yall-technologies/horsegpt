import { Lane5LinksPage, lane5LinksMetadata } from "@features/admin-studio/server";
export const metadata = lane5LinksMetadata;
export default function Page() {
  return <Lane5LinksPage title="Minors-first moderation" body="Minor reports stay first in the queue." />;
}
