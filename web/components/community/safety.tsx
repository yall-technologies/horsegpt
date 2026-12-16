import { BlockButton } from "@/components/block-button";
import { ReportForm } from "@/components/report-form";

// Report (and optionally block) the member behind a post, listing or card. Reuses the app's report and block pieces:
// reports go to the admins' queue as a report about the member; a block hides everything of theirs both ways.
export function ReportMember({ userId, what, back, block }: { userId: string; what: string; back: string; block?: boolean }) {
  return (
    <section aria-label="Safety" className="grid items-start gap-2">
      <ReportForm kind="member" id={userId} what={what} />
      {block && <BlockButton userId={userId} back={back} label="Block this member" />}
    </section>
  );
}
