import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { CameraView, KIND_LABEL } from "@/components/connect/camera";
import { Icon, PageHeader } from "@/components/ui";
import { getCamera } from "@/lib/data/connect";
import { removeCameraAction } from "../../actions";

export const metadata: Metadata = { title: "Camera" };

export default async function CameraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const cam = await getCamera(id);
  if (!cam) notFound();
  return (
    <div className="mx-auto grid max-w-[960px] gap-4">
      <div><Link href="/connect/cameras" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Barn cameras</Link></div>
      {sp.new && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Camera saved.</p>}
      <PageHeader title={cam.name} sub={KIND_LABEL[cam.kind]} />
      <CameraView name={cam.name} url={cam.streamUrl} kind={cam.kind} />
      <form action={removeCameraAction} className="mt-4 border-t border-line pt-4">
        <input type="hidden" name="id" value={cam.id} />
        <ConfirmButton label="Remove camera" confirmLabel="Tap again to remove" className="btn btn-danger min-h-12" />
      </form>
    </div>
  );
}
