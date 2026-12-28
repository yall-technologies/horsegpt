import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LiveRefresh } from "@/components/events/live-refresh";
import { getTz } from "@core/config/tz";
import { ButtonLink } from "@core/ui/button";
import { Logo } from "@core/ui/logo";
import { SpotMap } from "../components/live/spot-map";
import { readLiveLink } from "../data/live-link";
import { mapsLink, minutesWords } from "../domain/ride-core";
import { LOW_BATTERY, isQuiet } from "../domain/live-view";

const REFRESH_SECONDS = 30;

export const liveMetadata: Metadata = { title: "Follow a ride", robots: { index: false, follow: false }, referrer: "no-referrer" };

const Frame = ({ children }: { children: ReactNode }) => <main id="main" className="mx-auto grid min-h-dvh max-w-[640px] content-start gap-5 bg-main px-5 pb-12 pt-6"><Logo />{children}</main>;

/** What someone sees when a rider sends them a live link. No sign-in, unless the rider is under 18. */
export async function LivePage({ params }: { params: Promise<{ token: string }> }) {
  const [{ link: k, failed }, tz] = await Promise.all([params.then((p) => readLiveLink(p.token)), getTz()]);
  if (failed) return <Frame><h1>This page didn&rsquo;t load</h1><p role="alert">Check your signal and open the link again.</p></Frame>;
  if (!k) return <Frame><h1>This link isn&rsquo;t showing a ride</h1><p>The ride is over, the rider turned the link off, or its time ran out. If the rider is under 18, <a href="/sign-in">sign in</a> as their linked parent or someone they&rsquo;re connected with, then open the link again.</p></Frame>;
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz, timeZoneName: "short" });
  const minutes = k.minutesAgo;
  return (
    <Frame>
      <LiveRefresh seconds={REFRESH_SECONDS} />
      <header className="grid gap-1">
        <h1 className="long-text">{k.rider_name} is riding</h1>
        <p className="long-text text-muted">{k.horse_name ? `On ${k.horse_name}. ` : ""}Started {time(k.started_at)}.</p>
      </header>
      {k.lat === null || k.lng === null || !k.seen_at ? <p role="status">Waiting for their phone to send a place. This page checks again on its own.</p> : (
        <section aria-labelledby="where-h" className="grid gap-3">
          <h2 id="where-h">Where they are</h2>
          <SpotMap lat={k.lat} lng={k.lng} name={k.rider_name} />
          <p role="status" className="text-[17px]"><span className="font-semibold">{minutes < 1 ? "Seen just now" : `Seen ${minutesWords(minutes)} ago`}</span>, at {time(k.seen_at)}.</p>
          {isQuiet(minutes) && <p className="notice">Nothing new for a while. They may have no signal, or their phone may be off. If you&rsquo;re worried, call them, then call 911.</p>}
          {k.battery !== null && k.battery <= LOW_BATTERY && <p className="notice">Their phone is down to {k.battery}% battery.</p>}
          <ButtonLink href={mapsLink(k.lat, k.lng)} variant="primary" icon="pin" target="_blank" rel="noopener noreferrer">Open in maps</ButtonLink>
        </section>
      )}
      <p className="text-[15px] text-muted">This link stops at {time(k.expires_at)}, or as soon as the rider turns it off.</p>
    </Frame>
  );
}
