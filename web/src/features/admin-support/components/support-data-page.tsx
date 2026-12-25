import type { Metadata } from "next";
import Link from "next/link";
import { myDataRequests } from "../server/support";
import { Card, ErrorState, Icon, PageHeader } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { StatusBadge } from "./bits";
import { DataRequestForm, DeleteRequestForm } from "./data-request";
import { CloseAccountForm } from "./close-account";

export const metadata: Metadata = { title: "Your data" };
const KIND: Record<string, string> = { export: "Full copy of your data", delete: "Delete account", correct: "Correct something", hide: "Hide a name" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export async function YourData() {
  const reqs = await myDataRequests();
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/support" className="inline-flex min-h-11 items-center">Back to help and support</Link></p>
      <PageHeader title="Your data" sub="Get a copy, fix something, hide a name, or delete your account. We finish every request within 30 days." />

      <section aria-labelledby="copy" className="mb-6 grid gap-3">
        <h2 id="copy">Download your data</h2>
        <Card className="grid gap-3">
          <p>One file with your account, pages, horses, records, money, chats, invites, reports and support messages. It downloads now.</p>
          {/* A plain link: the file is made on the server for the signed-in member only. */}
          <a href="/support/data/export" download className={buttonClass("primary", "md", "w-full sm:w-auto sm:justify-self-start")}>
            <Icon name="file" />Download my data (JSON file)
          </a>
          <p className="text-[15px] text-muted">Want the photos, videos and papers you uploaded too? Ask for a full copy and we&rsquo;ll email it.</p>
          <DataRequestForm kind="export" label="Ask for a full copy" />
        </Card>
      </section>

      <section aria-labelledby="fix" className="mb-6 grid gap-3">
        <h2 id="fix">Fix something or hide a name</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="grid content-start gap-2">
            <h3>Something about you is wrong</h3>
            <DataRequestForm kind="correct" label="Send correction" noteLabel="What's wrong, and what's right?" noteRequired />
          </Card>
          <Card className="grid content-start gap-2">
            <h3>Hide a name</h3>
            <DataRequestForm kind="hide" label="Ask to hide it" noteLabel="Which name, and where you saw it" noteRequired />
          </Card>
        </div>
      </section>

      <section aria-labelledby="close" className="mb-6 grid gap-3">
        <h2 id="close">Close your account</h2>
        <Card className="grid gap-3 border-error-line">
          <p>Your account closes right away and any paid plan stops. For 90 days you can sign in and reactivate to get everything back, including your spot with the people who invited you. After 90 days you can&rsquo;t reopen it yourself. Closing keeps everything, including your name, phone number and email.</p>
          <CloseAccountForm />
        </Card>
      </section>

      <section aria-labelledby="delete" className="mb-6 grid gap-3">
        <h2 id="delete">Delete your account</h2>
        <Card className="grid gap-3 border-error-line">
          <p>This takes down your profile, your pages, your horses and your chats. It can&rsquo;t be undone. Any paid plan stops. We keep your name, phone number and email on file. We email you to confirm first.</p>
          <DeleteRequestForm />
        </Card>
      </section>

      <section aria-labelledby="sent" className="grid gap-3">
        <h2 id="sent">Requests you sent</h2>
        {reqs.state === "error" ? <ErrorState title="Your requests didn't load" body="Reload the page to try again." />
          : reqs.rows.length === 0 ? <p className="text-muted">{reqs.state === "missing" ? "Requests you send show up here with their status." : "None yet."}</p>
          : (
            <ul className="grid gap-2">
              {reqs.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1 font-semibold">{KIND[r.kind] ?? r.kind}</span>
                  <span className="text-[14px] text-muted tabular-nums">Sent {day(r.created_at)}{r.status !== "done" && r.due_at ? ` · due by ${day(r.due_at)}` : ""}</span>
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          )}
        <p className="text-[15px] text-muted">Questions about your data? Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>. See the <Link href="/privacy">privacy page</Link>.</p>
      </section>
    </div>
  );
}
