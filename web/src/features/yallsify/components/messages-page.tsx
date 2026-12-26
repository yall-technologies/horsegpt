import { getTz } from "@core/config/tz";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import { deskPage } from "@core/desk/pages";
import { LeadList } from "./lead-list";
import { QuestionList } from "./question-list";
import { SiteFrame, type SiteParams } from "./site-frame";

const SUB = "People who used your contact form. Newest first.";
/** The address a notice opens: every website of one page at once. No website can take this name. */
const ALL = "mine";

export async function SiteMessagesPage({ params, searchParams }: SiteParams & { searchParams: Promise<{ page?: string }> }) {
  const [{ slug }, query, tz] = await Promise.all([params, searchParams, getTz()]);
  if (slug !== ALL) return <SiteFrame slug={slug} tab="messages" sub={SUB}>{async (site, page) => <><LeadList page={page.id} site={site.id} tz={tz} /><QuestionList page={page.id} site={site.id} tz={tz} /></>}</SiteFrame>;
  const { page, pages } = await deskPage(query.page), back = { href: "/sites", label: "Your website" };
  if (!page) return <DeskFrame title="Messages" back={back}><NoPageYet what="Ranch Sites" /></DeskFrame>;
  return (
    <DeskFrame title="Messages" sub={SUB} back={{ ...back, href: `/sites?page=${page.id}` }} which={{ page, pages, path: `/sites/${ALL}/messages` }}>
      <LeadList page={page.id} tz={tz} />
      <QuestionList page={page.id} tz={tz} />
    </DeskFrame>
  );
}
