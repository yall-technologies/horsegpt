import { textFailReason } from "../domain/text-outcome";
import { getTextHealth } from "../services/get-text-health";
import { DataTable, Section, StatTile, num, td } from "./bits";

const REPORT_TO = `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/api/webhooks/twilio`;

/** Whether sign-in texts are arriving, on the Overview. */
export async function TextHealth() {
  const t = await getTextHealth();
  const done = t ? t.delivered + t.failed : 0;
  const share = t && done ? `${((t.failed / done) * 100).toFixed(1)}%` : "None yet";
  return (
    <Section id="texts" title="Sign-in texts">
      {!t ? <p role="alert" className="error-box">Text results couldn&rsquo;t load.</p>
        : !t.ever ? <p className="text-muted">No results yet. In Twilio, set the delivery status callback to <span className="break-all font-semibold text-ink">{REPORT_TO}</span> and they show here.</p>
        : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Arrived" n={t.delivered} state="ok" sub={`Last ${t.hours} hours`} />
              <StatTile label="Didn’t arrive" n={share} state="ok" sub={`${num(t.failed)} texts. Admins are told above ${t.limit_percent}%.`} href="/admin/settings" linkLabel="Change the limit" />
              <StatTile label="No answer yet" n={t.sending} state="ok" sub="Sent, but the carrier hasn’t reported back." />
            </div>
            {t.reasons.length > 0 && (
              <DataTable caption="Why texts didn’t arrive" head={["Why", "Twilio code", "Texts"]}>
                {t.reasons.map((r) => (
                  <tr key={r.code ?? 0}>
                    <td className={td}>{textFailReason(r.code)}</td>
                    <td className={`${td} tabular-nums`}>{r.code ?? "None"}</td>
                    <td className={`${td} tabular-nums`}>{num(r.texts)}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </>
        )}
    </Section>
  );
}
