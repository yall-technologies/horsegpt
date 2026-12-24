import type { Metadata } from "next";
import Link from "next/link";
import { CameraForm, KIND_LABEL } from "./connect/camera";
import { Badge, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { callName, listHorses } from "@/lib/data/care";
import { listCameras } from "../services/list-cameras";
import { myBarns } from "../services/my-barns";
import { SensorPanel } from "@features/ranchwatch/server";

export const camerasMetadata: Metadata = { title: "Barn cameras" };

export async function CamerasPage() {
  const [cams, barns, horses] = await Promise.all([listCameras(), myBarns(), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  return (
    <div className="mx-auto grid max-w-[960px] gap-6">
      <div><Link href="/connect" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Connections</Link></div>
      <PageHeader title="Barn cameras" sub="Keep your stall and barn camera links in one place and watch them from here. Only you and your barn team see them." />
      <section aria-labelledby="cams-h" className="grid gap-3">
        <h2 id="cams-h" className="text-[20px]">Your cameras</h2>
        {cams.failed ? <p role="alert" className="error-box">Your cameras didn&rsquo;t load. Check your signal and reload the page.</p>
          : cams.rows.length === 0 ? <EmptyState icon="camera" title="No cameras yet" body="Add your first camera link below." />
          : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {cams.rows.map((c) => (
                <li key={c.id}>
                  <Link href={`/connect/cameras/${c.id}`} className="flex h-full items-center gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-ink text-white"><Icon name="video" size={22} /></span>
                    <span className="grid min-w-0"><span className="font-bold long-text">{c.name}</span>
                      <span className="text-[15px] text-muted">{KIND_LABEL[c.kind]}{c.animalId && names.get(c.animalId) ? ` · ${names.get(c.animalId)}` : ""}</span>
                      {!c.mine && <Badge className="mt-1 justify-self-start">Shared by your barn</Badge>}</span>
                    <Icon name="chevronRight" className="ml-auto text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
      <SensorPanel />
      <section aria-labelledby="add-h" className="grid gap-3">
        <h2 id="add-h" className="text-[20px]">Add a camera</h2>
        <Card><CameraForm barns={barns} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} /></Card>
        <Card tone="cream" className="grid gap-2">
          <h3 className="text-[17px]">How to find your camera&rsquo;s link</h3>
          <ul className="ml-5 list-disc space-y-1.5">
            <li><strong>Camera app with a &ldquo;share&rdquo; button</strong>: open the camera in its app, tap Share or Share link, and copy the link. Many apps give a web page link; pick &ldquo;The camera&rsquo;s own web page&rdquo;.</li>
            <li><strong>Live stream link</strong>: some cameras and video services give a link ending in <code>.m3u8</code>. That plays right here.</li>
            <li><strong>Picture link</strong>: many network cameras have a snapshot link ending in <code>.jpg</code>. We refresh it every 10 seconds.</li>
            <li>The link must start with <code>https://</code>. If your camera only gives <code>http://</code> or a local address (like 192.168&hellip;), it can&rsquo;t be watched safely from outside your barn; use the camera&rsquo;s own app or cloud link.</li>
            <li>Never paste your camera&rsquo;s password into the link.</li>
          </ul>
        </Card>
      </section>
    </div>
  );
}
