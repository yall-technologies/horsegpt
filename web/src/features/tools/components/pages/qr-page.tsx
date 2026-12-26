import type { Metadata } from "next";
import { BackLink } from "../back-link";
import { QrMaker } from "../qr-maker";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { horseHref } from "@/lib/data/horses";

export const qrMetadata: Metadata = { title: "QR codes" };

export async function QrPage() {
  const { rows } = await listHorses();
  return (
    <>
      <BackLink />
      <PageHeader title="QR codes" sub="Make a QR code for a horse's page, any link or text, or a stall card. It's made on your phone: nothing is sent anywhere." />
      <QrMaker horses={rows.map((h) => ({ id: h.id, name: callName(h), path: horseHref({ id: h.id, name: h.name, registry_ref: h.registryRef }) }))} />
    </>
  );
}
