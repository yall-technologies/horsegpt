import type { Metadata } from "next";
import Link from "next/link";
import { AddPersonForm } from "@/components/people/add-person-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add person" };

export default async function AddProfilePerson({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = `/profiles/${slug}`;
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <Link href={back} className="inline-flex min-h-12 items-center">Back to the page</Link>
      <PageHeader title="Add a person" sub="Add an owner, trainer, rider, staff member or business tied to this page. One person can have several roles." />
      <AddPersonForm targetKind="profile" target={slug} back={back} what="the page" />
    </div>
  );
}
