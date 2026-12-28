import type { Metadata } from "next";
import Link from "next/link";
import { removeContactAction } from "../../actions/remove-contact";
import { BackLink } from "../back-link";
import { ContactEdit, ContactForm } from "../contact-forms";
import { DeleteButton } from "../delete-button";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { listContacts } from "../../data/contacts";

export const emergencyMetadata: Metadata = { title: "Emergency contacts" };

export async function EmergencyPage() {
  const contacts = await listContacts();
  return (
    <>
      <BackLink />
      <PageHeader title="Emergency contacts" sub={<>The people to call if something happens to you or your horse. They&rsquo;re private to you until you put them on something.</>} />
      <div className="grid max-w-3xl gap-5">
        <p className="notice"><span>Used on your stall cards, safety tag pages and printed horse cards. You pick which ones show on each.</span> <Link href="/tools/stall-card" className="inline-flex min-h-11 items-center">Go to stall cards</Link></p>
        {contacts.failed ? <ErrorState title="Your contacts didn't load." body="It may be a weak signal. Reload the page to try again." />
          : contacts.rows.length === 0 ? (
            <Card tone="cream"><p className="font-semibold">No emergency contacts yet.</p><p className="text-muted">Add at least one person who can make decisions about your horse if you can&rsquo;t be reached.</p></Card>
          ) : (
            <ul className="grid gap-2" data-testid="contact-list">
              {contacts.rows.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="grid min-w-0">
                    <span className="font-bold">{c.name}{c.relation && <span className="font-normal text-muted"> · {c.relation}</span>}</span>
                    <a href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`} className="num inline-flex min-h-11 items-center">{c.phone}</a>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <ContactEdit contact={c} />
                    <DeleteButton action={removeContactAction} id={c.id} label="Remove" confirmLabel="Tap again to remove" name={c.name} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        <Card><h2 className="mb-3">Add a contact</h2><ContactForm /></Card>
        <p className="text-[15px] text-muted">Numbers are kept in a locked part of the database that only you can read.</p>
      </div>
    </>
  );
}
