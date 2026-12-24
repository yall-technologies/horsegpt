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
      <PageHeader title="InviteClub" sub="Share your locked /join/@username link or QR. One tap opens the phone share sheet." />
      {username ? (
        <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <JoinQr text={path} label={`QR for ${path}`} />
          <p className="font-semibold">{path}</p>
          <ShareJoinLink path={path} />
        </section>
      ) : null}
      <InvitePage />
    </div>
  );
}
