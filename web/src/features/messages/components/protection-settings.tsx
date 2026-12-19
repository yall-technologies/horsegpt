import { protectionMine } from "../services/protection-mine";
import { protectAction } from "../actions/protect-action";
import { safetyAction } from "../actions/safety-action";
import { safetyReads } from "../services/safety-reads";

// In Message settings: Tighter protection (off unless I turn it on) and the devices that hold my sealed-chat key.
export async function ProtectionSettings() {
  const [p, s] = await Promise.all([protectionMine(), safetyReads({ notice: true })]);
  return (
    <>
      {p.tight !== null && (
        <form action={protectAction} className="grid gap-2">
          <h2 className="text-[18px]">Tighter protection</h2>
          <p className="text-[14.5px] text-muted">Only people you follow can start a chat with you (people you wrote to first can answer), and your typing and online dots stay hidden. It&rsquo;s {p.tight ? "on" : "off"}.</p>
          <input type="hidden" name="tool" value="tight" /><input type="hidden" name="on" value={p.tight ? "0" : "1"} />
          <button type="submit" className="btn btn-secondary min-h-12 justify-self-start">{p.tight ? "Turn off tighter protection" : "Turn on tighter protection"}</button>
        </form>
      )}
      <form action={safetyAction} className="grid gap-2">
        <h2 className="text-[18px]">Location notice</h2>
        <p className="text-[14.5px] text-muted">On a new chat, say when the other account may be in another country (a common horse-sale scam). It never shows where. It&rsquo;s {s.noticeOn ? "on" : "off"}.</p>
        <input type="hidden" name="tool" value="notice" /><input type="hidden" name="on" value={s.noticeOn ? "0" : "1"} />
        <button type="submit" className="btn btn-secondary min-h-12 justify-self-start">{s.noticeOn ? "Turn off location notices" : "Turn on location notices"}</button>
      </form>
      {p.devices !== null && (
        <section className="grid gap-2" aria-label="Sealed chat devices">
          <h2 className="text-[18px]">Sealed chat devices</h2>
          <p className="text-[14.5px] text-muted">Each device that opened Messages has its own key for sealed chats. Remove one you no longer use; it can&rsquo;t open new sealed messages.</p>
          {p.devices.length === 0 ? <p className="text-muted">No devices yet.</p> : (
            <ul className="grid gap-2">{p.devices.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-4 py-2">
                <span>{d.label ?? "Device"} <span className="text-muted">· since <time dateTime={d.since}>{new Date(d.since).toLocaleDateString("en-US")}</time></span></span>
                <form action={protectAction}><input type="hidden" name="tool" value="key_revoke" /><input type="hidden" name="key" value={d.id} />
                  <button type="submit" className="btn btn-ghost min-h-11">Remove</button></form>
              </li>
            ))}</ul>
          )}
        </section>
      )}
    </>
  );
}
