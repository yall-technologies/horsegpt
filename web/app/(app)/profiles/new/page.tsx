import type { Metadata } from "next";
import { ProfileForm } from "@features/accounts-signin";
import { createProfile } from "../actions";
import { KINDS, type Kind } from "@/lib/profiles";

export const metadata: Metadata = { title: "Make a page" };

export default async function NewProfile({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  return (
    <div className="grid gap-4">
      <h1>Make a page</h1>
      <ProfileForm action={createProfile} submitLabel="Make page" defaultKind={KINDS.includes(kind as Kind) ? (kind as Kind) : undefined} />
    </div>
  );
}
