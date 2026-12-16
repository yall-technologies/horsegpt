import type { Metadata } from "next";
import Link from "next/link";
import { AddPersonForm } from "@/components/people/add-person-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add person" };

export default async function AddHorsePerson({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const { id } = await params;
  const { name = "this horse" } = await searchParams;
  const back = `/horses/${id}?name=${encodeURIComponent(name)}&tab=people`;
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <Link href={back} className="inline-flex min-h-12 items-center">Back to {name}</Link>
      <PageHeader title="Add a person" sub={<>Add an owner, breeder, trainer, rider or business tied to <span className="font-semibold long-text">{name}</span>. One person can have several roles.</>} />
      <AddPersonForm targetKind="horse" target={decodeURIComponent(id)} back={back} what={name} />
    </div>
  );
}
