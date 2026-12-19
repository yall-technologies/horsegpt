import { socialSwitch } from "../config/switches";
import { ALERT_LABEL, ALERT_KINDS } from "./alert-kinds";
import { localToolAction } from "./local-actions";
import { myAlerts } from "./local-data";

// Unread area alerts at the top of the feed and Local (W36). Red fills the top when the Admin's takeover switch is on.
const label = (k: string) => (ALERT_KINDS as readonly string[]).includes(k) ? ALERT_LABEL[k as (typeof ALERT_KINDS)[number]] : "Alert";

export async function AlertBanner() {
  const [on, takeover] = await Promise.all([socialSwitch("social_alerts"), socialSwitch("social_alerts_red_takeover")]);
  if (!on) return null;
  const alerts = (await myAlerts()).rows.filter((a) => !a.read);
  if (!alerts.length) return null;
  return (
    <div className="grid gap-2">
      {alerts.map((a) => {
        const big = a.level === "red" && takeover;
        return (
          <section key={a.id} role={a.level === "red" ? "alert" : "status"} aria-label={`${label(a.kind)} alert`}
            className={`grid gap-2 rounded-[16px] border p-4 ${a.level === "red" ? "border-error bg-error-soft" : "border-gold-line bg-gold-soft"} ${big ? "min-h-[40vh] content-center text-center" : ""}`}>
            <p className="text-[14px] font-semibold uppercase tracking-wide">{label(a.kind)} · {a.level === "red" ? "Red" : "Yellow"}</p>
            <h2 className={big ? "text-[28px]" : "text-[18px]"}>{a.title}</h2>
            {a.body && <p className="long-text">{a.body}</p>}
            <p className="text-[14px] text-muted">Source: {a.source_url ? <a href={a.source_url} rel="noopener noreferrer" target="_blank" className="underline">{a.source}</a> : a.source} · until {new Date(a.expires_at).toLocaleString()}</p>
            <form action={localToolAction} className={big ? "justify-self-center" : ""}>
              <input type="hidden" name="do" value="read" /><input type="hidden" name="id" value={a.id} />
              <button type="submit" className="inline-flex min-h-12 items-center rounded-[12px] border border-line bg-card px-4 font-semibold">Got it</button>
            </form>
          </section>
        );
      })}
    </div>
  );
}
