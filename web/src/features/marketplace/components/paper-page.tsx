import "server-only";
import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, EmptyState, ErrorState, Icon, PageHeader } from "@core/ui";
import { db } from "@core/data/db";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/form";
import { paperRole, paperState, paperTitle, type Paper, type PaperRole } from "../domain/paper-words";
import { dealWhen } from "../services/deal-when";
import { readPapers } from "../services/paper-read";
import { SignForm, TermsForm } from "./paper-forms";
import { PrintPaper } from "./paper-print";
import { Box, Section, linkClass } from "./section";

const PRINT = "@media print { @page { margin: 12mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } .paper { border: 0 !important; padding: 0 !important; font-size: 11pt; line-height: 1.35 } }";

/** One paper: the words, who has signed, and signing or changing it before it is finished. */
export async function PaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [me, found, when] = await Promise.all([getMe(), readPapers(id), dealWhen()]);
  if (found.failed) return <ErrorState title="This paper didn't load" body="Nothing was lost. Refresh to try again." />;
  const p = found.rows[0];
  if (!p || !me) return <EmptyState icon="search" title="Paper not found" body="Only the people on a paper can open it." action={{ label: "Your papers", href: "/deal-papers" }} />;
  const role = paperRole(p, me.userId, me.isAdmin);
  const open = p.status !== "signed" && Boolean(p.body);
  const sides = [
    { who: "Seller or owner", name: p.owner_signed, at: p.owner_signed_at },
    { who: "Buyer or other side", name: p.other_signed, at: p.other_signed_at },
  ];

  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <style>{PRINT}</style>
      <Link href="/deal-papers" className="no-print inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Your papers</Link>
      <div className="no-print"><PageHeader title={paperTitle(p)} sub={<Badge tone={p.status === "signed" ? "ok" : "neutral"}>{paperState(p)}</Badge>} /></div>

      <article className="paper grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6" aria-label="The paper">
        <h2 className="text-[19px]">{paperTitle(p)}</h2>
        {p.body ? <p className="whitespace-pre-line long-text" data-no-translate>{p.body}</p> : <p>No words were saved for this paper.</p>}
        <ul className="grid gap-3 border-t border-line pt-3" aria-label="Signatures">
          {sides.map((s) => (
            <li key={s.who}>
              <p className="text-[14.5px] text-muted">{s.who}</p>
              {s.name ? <p><span className="font-semibold" data-no-translate>{s.name}</span> <span>signed on</span> <span>{s.at ? when(s.at) : ""}</span></p> : <p>Not signed yet</p>}
            </li>
          ))}
        </ul>
      </article>

      <div className="no-print grid gap-4">
        <div><PrintPaper /></div>
        {open && <Sign paper={p} role={role} me={me.userId} />}
        {open && role !== "none" && <TermsForm paper={p.id} terms={p.terms ?? ""} liens={p.liens ?? ""} />}
        {p.order_id && <p><Link href={`/market/deals/${p.order_id}`} className={linkClass}>Go to the deal</Link></p>}
      </div>
    </div>
  );
}

// Each side signs once. A member under 18 can't sign: a linked parent or guardian signs for them.
async function Sign({ paper, role, me }: { paper: Paper; role: PaperRole; me: string }) {
  if (role === "none") return null;
  if (role !== "parent") {
    const { sb } = await db();
    if (role === "owner" ? paper.owner_signed : paper.other_signed) {
      // A parent who deals with their own child signs their own side first, then the child's.
      const { data: child } = await sb.rpc("is_my_child", { p_user: role === "owner" ? paper.counterparty_id : paper.owner_id });
      return child ? <SignSection paper={paper} forChild /> : <Box><p>You have signed. Waiting for the other side.</p></Box>;
    }
    const { data: minor } = await sb.rpc("is_minor_account", { p_user: me });
    if (minor) return <Box><p>Your linked parent or guardian signs this one for you.</p></Box>;
  }
  return <SignSection paper={paper} forChild={role === "parent"} />;
}

// The words on this page go back with the name, marked by their fingerprint, so terms changed since are not signed.
const SignSection = ({ paper, forChild }: { paper: Paper; forChild: boolean }) => (
  <Section id="sign" title="Sign the paper" sub={forChild ? "You are signing for your child." : undefined}>
    <SignForm key={forChild ? "child" : "own"} paper={paper.id} words={createHash("md5").update(paper.body ?? "").digest("hex")} />
  </Section>
);
