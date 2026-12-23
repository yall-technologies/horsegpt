import { PageHeader } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { InvitePage } from "./invite-page";
import { JoinQr } from "./join-qr";
import { ShareJoinLink } from "./share-join-link";

export async function InviteClubPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("accounts").select("username").eq("user_id", me?.userId ?? "").maybeSingle();
  const username = (data as { username?: string | null } | null)?.username ?? me?.handle ?? "";
  const path = username ? `/join/@${username}` : "/invite";
  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      <PageHeader title="InviteClub" sub="Your own link. Anyone who joins from it counts as yours." />
      {username ? (
        <section className="grid justify-items-center gap-4 rounded-[20px] bg-card p-6 text-center">
          <JoinQr text={path} label={`QR for ${path}`} />
          <p className="text-[18px] font-semibold long-text">@{username}</p>
          <ShareJoinLink path={path} />
        </section>
      ) : null}
      <InvitePage nested />
    </div>
  );
}
