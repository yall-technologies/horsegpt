import type { Metadata } from "next";
import Link from "next/link";
import { removeContactAction } from "@/app/(app)/tools/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { BackLink } from "@/components/tools/back-link";
import { ContactEdit, ContactForm } from "@/components/tools/contact-forms";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { listContacts } from "@/lib/data/tools";

export const metadata: Metadata = { title: "Emergency contacts" };

export default async function EmergencyPage() {
  const contacts = await listContacts();
  return (
    <>
      <BackLink />
      <PageHeader title="Emergency contacts" sub={<>The people to call if something happens to you or your horse. They&rsquo;re private to you, and you choose which ones go on a <Link href="/tools/stall-card">stall card</Link>.</>} />
      <div className="grid max-w-3xl gap-5">
        {contacts.failed ? <ErrorState title="Your contacts didn't load." body="It may be a weak signal. Reload the page to try again." />
          : contacts.rows.length === 0 ? (
            <Card tone="cream"><p className="font-semibold">No emergency contacts yet.</p><p className="text-muted">Add at least one person who can make decisions about your horse if you can&rsquo;t be reached.</p></Card>
          ) : (
            <ul className="grid gap-2" data-testid="contact-list">
              {contacts.rows.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="grid min-w-0">
                    <span className="font-bold">{c.name}{c.relation && <span className="font-normal text-muted"> · {c.relation}</span>}</span>
                    <a href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`} className="num inline-flex min-h-11 items-center">{c.phone}</a>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <ContactEdit contact={c} />
                    <form action={removeContactAction}><input type="hidden" name="id" value={c.id} />
                      <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-error hover:bg-error-soft" />
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
        {contacts.rows.length < 10 && (
          <Card><h2 className="mb-3">Add a contact</h2><ContactForm /></Card>
        )}
        <p className="text-[15px] text-muted">Up to 10 contacts. Numbers are kept in a locked part of the database that only you can read.</p>
      </div>
    </>
  );
}
