import Link from "next/link";
import { ButtonLink, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import type { BarnPlace } from "@/lib/data/riding";
import { formatDistance, formatTemp, fToC, type Units } from "@/lib/units";
import type { WeatherResult } from "@/lib/weather";
import { careAlerts, heatIndex, windChill, type Alert } from "@/lib/weather-core";

const dayName = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const t = (f: number | null, u: Units) => (f == null ? "–" : formatTemp(Math.round(f), u.temp).replace(/\.0 /, " "));
/** Short degrees for small tiles: "52°". */
const deg = (f: number | null, u: Units) => (f == null ? "–" : `${Math.round(u.temp === "C" ? fToC(f) : f)}°`);
const wind = (mph: number | null, u: Units) => (mph == null ? null : u.distance === "km" ? `${formatDistance(mph, "km").replace(" km", "")} km/h` : `${mph} mph`);

const THREE = 3;
const TONE: Record<Alert["level"], string> = {
  danger: "border-[#E7B8B1] bg-error-soft", caution: "border-gold-line bg-gold-soft", info: "border-line bg-side",
};

export function AlertList({ alerts, compact }: { alerts: Alert[]; compact?: boolean }) {
  if (!alerts.length) return null;
  return (
    <ul className="grid gap-2">
      {alerts.map((a) => (
        <li key={a.title} className={cx("rounded-[12px] border p-3", TONE[a.level])}>
          <p className="flex items-start gap-2 font-semibold"><Icon name={a.level === "info" ? "sun" : "alert"} className={cx("mt-0.5", a.level === "danger" && "text-error")} />
            <span><span className="sr-only">{a.level === "danger" ? "Warning: " : a.level === "caution" ? "Caution: " : ""}</span>{a.title}</span></p>
          {!compact && (
            <ul className="mt-1 list-disc pl-6 text-[15px]">
              {a.tips.map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Weather at the barn (or another saved place): now, the days ahead and horse-care warnings. compact = the card on Today. */
export function WeatherView({ barn, result, units, compact, title = "Weather at the barn" }: { barn: BarnPlace | null; result: WeatherResult | null; units: Units; compact?: boolean; title?: string }) {
  const head = (
    <div className="flex items-center gap-2">
      <h2 className={cx("flex-1", compact && "text-[18px]")}>{compact ? <Link href="/weather" className="text-ink no-underline hover:underline">Weather at the barn</Link> : "Now"}</h2>
      {compact && <Icon name="sun" className="text-teal" />}
    </div>
  );
  if (!barn) {
    return (
      <section aria-label={title} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        {head}
        <p className="text-muted">Save where your barn is to see the weather and heat or cold warnings with care tips. US barns only.</p>
        <ButtonLink href="/settings#barn" size="sm" icon="pin" className="justify-self-start">Set barn location</ButtonLink>
      </section>
    );
  }
  if (!result || !result.ok) {
    const notUs = result && !result.ok && result.reason === "not_us";
    return (
      <section aria-label={title} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        {head}
        <p role="alert" className="flex items-start gap-2"><Icon name="alert" className="mt-0.5 text-error" />
          {notUs ? <span>Weather works for places in the United States only, and {barn.label} looks to be outside it. <Link href="/settings#barn">Change your barn&apos;s location</Link>.</span>
            : <span>The weather service isn&apos;t answering right now. This place is saved; check back in a few minutes.</span>}
        </p>
      </section>
    );
  }
  const f = result.forecast;
  const alerts = careAlerts(f);
  const feels = f.now.tempF != null && f.now.humidity != null && f.now.tempF >= 80 ? heatIndex(f.now.tempF, f.now.humidity)
    : f.now.tempF != null && f.now.windMph != null ? windChill(f.now.tempF, f.now.windMph) : null;
  return (
    <section aria-label={title} className={cx("grid content-start gap-3 rounded-[16px] border border-line bg-card", compact ? "p-4" : "p-4 md:p-6")}>
      {head}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className={cx("num font-bold leading-none", compact ? "text-[30px]" : "text-[34px]")}>{t(f.now.tempF, units)}</p>
        <div className="min-w-0 text-[15px]">
          <p className="font-semibold">{f.now.text || "Now"}</p>
          <p className="text-muted">{[feels != null && f.now.tempF != null && Math.abs(feels - f.now.tempF) >= 2 ? `Feels like ${t(feels, units)}` : null,
            f.now.humidity != null ? `Humidity ${f.now.humidity}%` : null, wind(f.now.windMph, units) ? `Wind ${wind(f.now.windMph, units)}` : null].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      {!compact && <p className="text-[14px] text-muted">{f.place ? `Near ${f.place}` : barn.label} · from the National Weather Service</p>}
      <AlertList alerts={compact ? alerts.slice(0, 1) : alerts} compact={compact} />
      {f.days.length > 0 && (
        <ul aria-label={`Next ${f.days.length} days`} className={cx("grid gap-2", f.days.length > THREE ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
          {f.days.map((d) => (
            <li key={d.date} className={cx("grid content-start gap-0.5 rounded-[12px] border border-line bg-side text-center", compact ? "p-2" : "p-2.5")}>
              <span className="font-semibold">{dayName(d.date)}</span>
              <span className="num text-[15px]"><span className="sr-only">High </span>{compact ? deg(d.highF, units) : t(d.highF, units)}<span aria-hidden="true"> / </span><span className="sr-only">, low </span>{compact ? deg(d.lowF, units) : t(d.lowF, units)}</span>
              {!compact && <span className="text-[14px] text-muted">{d.text}</span>}
              {d.rainPct != null && d.rainPct >= (compact ? 30 : 1) && <span className="text-[13.5px] text-muted">Rain {d.rainPct}%</span>}
            </li>
          ))}
        </ul>
      )}
      {compact && <Link href="/weather" className="text-[15px]">Full forecast and care tips</Link>}
    </section>
  );
}
