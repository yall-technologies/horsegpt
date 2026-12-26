import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { setDevice } from "../actions/foal-watch";
import { quietWords } from "../domain/watch-words";
import type { Device, Watch } from "../services/load-watches";
import { WatchAddress } from "./watch-address";

/** Her foaling alarm or barn camera. `heard` is the last time it called, already written out. */
export function WatchDevice({ watch, device, site, heard }: { watch: Watch; device: Device | null; site: string; heard: string | null }) {
  const hidden = (want: string) => ({ breeding: watch.breeding_id, want });
  const address = device ? `${site}/api/foal-alarm/${device.token}` : "";
  return (
    <section aria-labelledby="device-h" className="grid gap-4 rounded-[16px] border border-line bg-card px-4 py-4 md:px-5">
      <h2 id="device-h">Foaling alarm or barn camera</h2>
      {!device && watch.device_on !== null ? <p role="alert">Her alarm address can&apos;t be read right now. It still works. Try again in a minute.</p>
        : !device ? (
          <>
            <p>Most foaling alarms and barn cameras can open a web address when they go off. Make one for her and paste it into the device.</p>
            <ActionForm action={setDevice} submit="Make her alarm address" icon="plus" hidden={hidden("new")} />
          </>
        ) : (
          <>
            {watch.device_quiet && heard && <p role="alert" className="rounded-[12px] border-2 border-error bg-error-soft px-3 py-3 text-[19px] font-bold">{quietWords(heard)}</p>}
            <p className="num"><span className="font-semibold">{device.is_on ? "On." : "Off. It can't raise an alarm."}</span>{" "}
              {heard ? `Last heard from: ${heard}.` : "Nothing heard from it yet. Test it before you count on it."}</p>
            <WatchAddress title="Alarm address" help="Paste this where the device asks what to open when it goes off. Opening it rings her alarm." address={address} copy="Copy alarm address" />
            <WatchAddress title="Still-alive address" help="If the device can check in every few minutes, paste this there. You'll be warned if it goes quiet." address={`${address}?alive=1`} copy="Copy still-alive address" />
            <p className="text-[15px] text-muted">Keep these private. Anyone who has the alarm address can ring her alarm.</p>
            <ActionForm action={setDevice} submit={device.is_on ? "Turn it off" : "Turn it on"} hidden={hidden(device.is_on ? "off" : "on")} variant="secondary" />
            <Disclosure summary="Make a new address" id="new-address">
              <p>The old addresses stop working right away. You will need to paste the new ones into the device.</p>
              <ActionForm action={setDevice} submit="Yes, make a new address" hidden={hidden("new")} variant="secondary" />
            </Disclosure>
          </>
        )}
    </section>
  );
}
