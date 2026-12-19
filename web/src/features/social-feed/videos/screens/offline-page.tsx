import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, PageHeader } from "@core/ui";
import { OfflineList } from "../offline-list";

export const videosOfflineMetadata: Metadata = { title: "Saved for offline" };

// SO-ST-117: videos saved on this phone, for the barn or the trailer with no signal.
export async function VideosOfflineScreen() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Saved for offline" sub="These play with no signal. Plays are counted when the signal comes back." action={<ButtonLink href="/videos" icon="video">All videos</ButtonLink>} />
      <OfflineList member={me.userId} />
    </div>
  );
}
