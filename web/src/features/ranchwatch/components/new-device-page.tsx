import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/entities/bits";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { KIND, KINDS } from "../config/limits";
import { loadChoices } from "../services/load-choices";
import { loadRules } from "../services/load-rules";
import { DeviceForm } from "./device-form";

export const newDeviceMetadata: Metadata = { title: "Add something to watch" };
type Props = { searchParams: Promise<{ kind?: string }> };

async function Body({ asked }: { asked?: string }) {
  const kind = KINDS.find((k) => k === asked);
  if (!kind) {
    return (
      <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
        <BackLink href="/ranch/watch">RanchWatch</BackLink>
        <PageHeader title="What do you want to watch?" />
        <ul className="grid gap-3 sm:grid-cols-2">
          {KINDS.map((k) => <li key={k}><Link href={`/ranch/watch/new?kind=${k}`} className="flex min-h-14 items-center rounded-[14px] border border-line bg-card px-4 text-[17px] font-semibold hover:bg-soft">{KIND[k].label}</Link></li>)}
        </ul>
      </div>
    );
  }
  const [choices, rules] = await Promise.all([loadChoices(), loadRules()]);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <BackLink href="/ranch/watch/new">Pick something else</BackLink>
      <PageHeader title={KIND[kind].label} sub="Only the name is needed. You can fill in the rest later." />
      <DeviceForm kind={kind} choices={choices} rules={rules} />
    </div>
  );
}
export async function NewDevicePage({ searchParams }: Props) {
  const { kind } = await searchParams;
  return <AppSwitch on="app_ranchwatch" name="RanchWatch">{() => <Body asked={kind} />}</AppSwitch>;
}
