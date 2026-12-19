import "server-only";
import { notFound } from "next/navigation";
import { getHorse } from "@/lib/data/horses";
import { peopleBase } from "@/lib/people";
import type { PageRef } from "@/lib/data/page-people";
import { REF_TEXT } from "../domain/text-limits";

// What every horse People screen needs: the horse, its short name, and the addresses of the People screens.
export async function horseCtx(params: Promise<{ id: string }>, searchParams: Promise<{ name?: string }>) {
  const { id } = await params;
  const { name } = await searchParams;
  const ref = decodeURIComponent(id).slice(0, REF_TEXT);
  const { horse } = await getHorse(ref, name?.trim() || undefined);
  if (!horse) notFound();
  const short = horse.callName || horse.name;
  const links = peopleBase("animal", ref, name?.trim() || horse.name);
  const page: PageRef = { kind: "animal", ref };
  return { ref, horse, short, page, ...links };
}
