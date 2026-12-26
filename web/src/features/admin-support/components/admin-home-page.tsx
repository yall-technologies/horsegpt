import type { Metadata } from "next";
import { adminOverview, requireAdmin } from "../server/admin";
import { aiUsage } from "../server/admin-quality";
import { listProducerRequests } from "../server/producer-requests";
import { PageHeader } from "@core/ui";
import { Section, StatTile, day, usd } from "./bits";
import { NeedsYou } from "./needs-you";

export const metadata: Metadata = { title: "Admin" };

// Admin home: real counts only, each tile on its own. A tile that can't load says so; the rest still show.
export async function AdminHome() {
  await requireAdmin();
  const monthDays = new Date().getUTCDate();
  const [o, ai, asks] = await Promise.all([adminOverview(), aiUsage(monthDays), listProducerRequests()]);
  const cost = ai.usage.rows.reduce((t, r) => t + Number(r.cost_cents ?? 0), 0);
  const calls = ai.usage.rows.reduce((t, r) => t + Number(r.calls ?? 0), 0);
  const run = o.lastRun.run;
  const pct = run && run.total ? Math.round(((run.passed ?? 0) / run.total) * 100) : null;
  return (
    <>
      <PageHeader title="Overview" sub="What needs you today, from the live data. Nothing here is estimated." />
      <NeedsYou />
      <Section id="needs" title="Needs a decision">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Open reports" n={o.openReports.n} state={o.openReports.state} href="/admin/reports" linkLabel="Open the report queue" />
          <StatTile label="Open support tickets" n={o.openTickets.n} state={o.openTickets.state} href="/admin/support" linkLabel="Open support tickets" />
          <StatTile label="Open data requests" n={o.openDataRequests.n} state={o.openDataRequests.state} href="/admin/data-requests" linkLabel="Open data requests" sub="Each is due 30 days after it came in." />
          <StatTile label="Waiting to run events" n={asks.rows.length} state={asks.state} href="/admin/claims#producers" linkLabel="Answer them" />
          <StatTile label="Reported answers" n={o.reportedAnswers.n} state={o.reportedAnswers.state} href="/admin/answer-test#reported" linkLabel="Check reported answers" />
          <StatTile label="Accounts on hold or banned" n={o.onHold.n} state={o.onHold.state} href="/admin/members?status=frozen" linkLabel="See accounts on hold" />
        </div>
      </Section>
      <Section id="members" title="Members and invites">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Members" n={o.members.n} state={o.members.state} href="/admin/members" linkLabel="Find a member" />
          <StatTile label="Joined in the last 7 days" n={o.newThisWeek.n} state={o.newThisWeek.state} />
          <StatTile label="Invites made" n={o.invitesMade.n} state={o.invitesMade.state} href="/admin/invites" linkLabel="See all invites"
            sub={o.invitesUsed.state === "ok" ? `${o.invitesUsed.n?.toLocaleString("en-US")} used to join` : undefined} />
          <StatTile label="Invites still waiting" n={o.invitesOpen.n} state={o.invitesOpen.state} sub="Not used, not expired, not turned off." />
        </div>
      </Section>
      <Section id="quality" title="Answers">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Last answer test" state={o.lastRun.state}
            n={run ? `${run.passed ?? 0} of ${run.total ?? 0}` : "No runs yet"}
            sub={run ? `${pct ?? 0}% passed · ${day(run.started_at)}${run.model ? ` · ${run.model}` : ""}` : undefined}
            href="/admin/answer-test" linkLabel="See answer test runs" />
          <StatTile label="Knowledge sources" n={o.knowledge.n} state={o.knowledge.state} href="/admin/knowledge" linkLabel="See knowledge sources" sub="Rulebooks and results files the chat can cite." />
          <StatTile label="AI cost this month" n={ai.usage.rows.length ? usd(cost) : "No calls recorded"} state={ai.usage.state}
            sub={ai.usage.rows.length ? `${calls.toLocaleString("en-US")} AI calls` : undefined} href="/admin/ai" linkLabel="See AI models and cost" />
        </div>
      </Section>
      <p className="text-[15px] text-muted">Growth numbers come from PostHog, errors from Sentry and uptime from Better Stack. Open those from their own sites until they are linked here.</p>
    </>
  );
}
