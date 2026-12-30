import { Fragment } from "react";
import { Badge, ConfirmButton, ErrorState } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { endSignIn } from "../actions/end-sign-in";
import { deviceName } from "../domain/device-name";
import { mySignIns } from "../services/my-sign-ins";
import { CareForm } from "./care-form";

const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Every device this account is signed in on, and signing the others out. */
export async function SignInDevices() {
  const { rows, state } = await mySignIns();
  const others = rows.filter((r) => !r.this_one).length;
  return (
    <section id="devices" aria-labelledby="h-devices" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 id="h-devices">Where you&rsquo;re signed in</h2>
      {state !== "ok" ? <ErrorState title="Your devices didn't load" body="Reload the page to try again." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="flex min-h-14 flex-wrap items-center gap-3 rounded-[14px] border border-line px-4 py-3">
              <span className="min-w-0 flex-1"><span className="block font-semibold">{deviceName(r.device).split(", ").map((part, n) => <Fragment key={part}>{n > 0 && ", "}<span>{part}</span></Fragment>)}</span>
                <span className="block text-[14.5px] text-muted"><span>Last used</span> <span className="tabular-nums">{day(r.last_used_at)}</span></span></span>
              {r.this_one ? <Badge tone="ok">This device</Badge> : (
                <CareForm action={endSignIn} fields={{ id: r.id }}>
                  <ConfirmButton label="Sign out" confirmLabel="Tap again to sign it out" className={buttonClass("secondary", "md")} aria={`Sign out ${deviceName(r.device)}`} />
                </CareForm>)}
            </li>
          ))}
        </ul>
      )}
      {others > 0 && <CareForm action={endSignIn}><ConfirmButton label="Sign out every other device" confirmLabel="Tap again to sign them all out" className={buttonClass("danger", "md")} /></CareForm>}
      <p className="text-[15px] text-muted">A device you sign out can take up to an hour to stop. If you don&rsquo;t know a device, change your password too.</p>
    </section>
  );
}
