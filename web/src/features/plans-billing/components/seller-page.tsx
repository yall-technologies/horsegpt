import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, EmptyState, ErrorState, Icon, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { getLang } from "@core/i18n/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { SELLER_PROBLEMS } from "../domain/seller-state";
import { sellerView, type SellerView } from "../services/seller-view";
import { AskParentButton } from "./ask-parent-button";
import { SellerStatus } from "./seller-status";

type Query = { child?: string; back?: string; problem?: string };
type Child = { user_id: string; display_name: string };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const link = "inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4";

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid w-full max-w-[760px] grid-cols-[minmax(0,1fr)] content-start gap-4">
    <PageHeader title="Card payments" sub="For people who sell on HorseGPT." />
    {children}
  </div>
);

/** What a seller under 18 sees: a parent or guardian does the sign-up, because Stripe asks for one too. */
function UnderAge({ view, tz, lang }: { view: SellerView; tz: string; lang: string }) {
  if (view.under_13 || !view.minors_on) return <Card><p>A parent or guardian sells from their own account and gets paid there.</p></Card>;
  if (!view.has_parent) return <Card className="grid gap-2"><p>You&rsquo;re under 18, so a parent or guardian sets this up. Link one to your account first.</p><p><Link href="/parent" className={link}>Link a parent or guardian</Link></p></Card>;
  return (
    <>
      {view.account && <SellerStatus view={view} child={null} mayOpen={false} tz={tz} lang={lang} />}
      {!view.cleared && view.state !== "blocked" && view.state !== "checking" && view.on && (
        <Card className="grid gap-3">
          <p>You&rsquo;re under 18, so your linked parent or guardian does this step with Stripe.</p>
          {view.asked_parent && <p className="font-semibold">You asked them. They have a notice about it.</p>}
          <AskParentButton again={view.asked_parent} />
        </Card>
      )}
    </>
  );
}

async function Children({ picked }: { picked: string | null }) {
  const { data } = await (await supabaseServer()).rpc("guardian_my_teens");
  const kids = (data ?? []) as Child[];
  if (!kids.length) return null;
  return (
    <section aria-labelledby="kids" className="grid gap-1">
      <h2 id="kids" className="text-[19px]">Your children who sell</h2>
      <p className="text-muted">You set up card payments for a child aged 13 to 17.</p>
      <p className="flex flex-wrap gap-x-5">
        {picked && <Link href="/pay/seller" className={link}>My own</Link>}
        {kids.map((k) => <Link key={k.user_id} href={`/pay/seller?child=${k.user_id}`} aria-current={k.user_id === picked ? "page" : undefined} className={link} data-no-translate>{k.display_name}</Link>)}
      </p>
    </section>
  );
}

export async function SellerPage({ searchParams }: { searchParams: Promise<Query> }) {
  const sp = await searchParams;
  const me = await getMe();
  const child = sp.child && UUID.test(sp.child) && sp.child !== me?.userId ? sp.child : null;
  if (!me) redirect("/sign-in?next=/pay/seller");
  const [{ view, refused, old }, tz, lang] = await Promise.all([sellerView(child), getTz(), getLang()]);
  if (refused) return <Frame><EmptyState icon="user" title="This isn't your child's account" body="Only a linked parent or guardian can open this." action={{ label: "My own card payments", href: "/pay/seller" }} /></Frame>;
  if (!view) return <Frame><ErrorState title="Your card payments didn't load" body="Reload the page to try again." /></Frame>;
  const problem = sp.problem ? SELLER_PROBLEMS[sp.problem] ?? SELLER_PROBLEMS.failed : null;
  const mayOpen = !view.under_18 || (child !== null && !view.under_13 && view.minors_on);
  return (
    <Frame>
      {problem && <p role="alert" className="flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2"><Icon name="alert" className="mt-0.5 text-error" /><span>{problem}</span></p>}
      {sp.back && !problem && <p role="status" className="rounded-[12px] border border-line bg-soft px-3 py-2">You&rsquo;re back from Stripe. This is where things stand now.</p>}
      {old && <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">Stripe didn&rsquo;t answer just now, so this may be out of date. Reload in a minute.</p>}
      {!view.on && (
        <Card className="grid gap-2">
          <h2 className="text-[21px]">Not open yet</h2>
          <p className="max-w-prose">Paying sellers by card has to pass a legal check first, so nobody can sign up yet. Until then buyers pay you directly, the way you agree with them.</p>
        </Card>
      )}
      {child && mayOpen && view.on && !view.other && (
        <Card tone="cream"><p>You&rsquo;re doing this for your child. Stripe asks for a parent or guardian for sellers aged 13 to 17, so you become the account holder and agree to Stripe&rsquo;s terms.</p></Card>
      )}
      {view.on && (view.under_18 && !child ? <UnderAge view={view} tz={tz} lang={lang} /> : mayOpen ? <SellerStatus view={view} child={child} mayOpen tz={tz} lang={lang} /> : <Card><p>A child under 13 can&rsquo;t have card payments. Sell from your own account instead.</p></Card>)}
      {!view.under_18 || child ? <Children picked={child} /> : null}
      <p className="text-[14.5px] text-muted">HorseGPT runs on Stripe&rsquo;s test system for now, so no real money moves.</p>
    </Frame>
  );
}
