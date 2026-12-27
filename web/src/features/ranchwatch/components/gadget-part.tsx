import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { gadgetKey } from "../actions/gadget-key";
import { KIND, kindOf } from "../config/limits";
import { whenWords } from "../domain/words";
import type { OneDevice } from "../services/load-device";

/** For someone who builds or sets up their own sensor: a key it can send readings with. */
export function GadgetPart({ one }: { one: OneDevice }) {
  const { d, gadgets, tz } = one, sample = KIND[kindOf(d.kind)].by === "number" ? '{"value": 40}' : '{"state": "on"}';
  if (!gadgets && !d.key_made_at) return null;
  return (
    <MoreBox title="Let a gadget send its readings">
      <div className="grid gap-3">
        {d.key_made_at && <p><span>It has a key, made</span> {whenWords(d.key_made_at, tz)}.</p>}
        {gadgets ? <>
          <p>Have it send a POST to this address, with the key you make here.</p>
          <pre className="overflow-x-auto rounded-[10px] bg-soft p-3 text-[14px]" translate="no" tabIndex={0} aria-label="How to send a reading">{`https://horsegpt.com/api/ranch/reading\nAuthorization: Bearer YOUR_KEY\n\n${sample}`}</pre>
          <div className="min-w-0 long-text"><ActionForm action={gadgetKey} submit={d.key_made_at ? "Make a new key and turn the old one off" : "Make a key"} variant="secondary" hidden={{ id: d.id }} /></div>
        </> : <p>Gadgets can&apos;t send readings right now. You can still type them.</p>}
        {d.key_made_at && <SureForm action={gadgetKey} hidden={{ id: d.id, off: "1" }} label="Turn the key off" sure="Tap again to turn it off" />}
      </div>
    </MoreBox>
  );
}
