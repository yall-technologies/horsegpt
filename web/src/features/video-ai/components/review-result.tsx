import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import type { Review } from "../data/reviews";
import type {
  BodyConditionResult, BreedResult, ConformationResult, GaitResult, HoofResult, MarkingsResult, RideResult, SaddleResult, Sure,
} from "../domain/schemas";
import { GaitWords } from "./gait-words";
import { MomentPlayer, type Moment } from "./moment-player";
import { Photo } from "@core/ui";

const WORK_ON_SHOWN = 3, HENNEKE_TOP = 9;

// Shows one AI look in plain sections. Every list is optional: a model that left something out just
// leaves that section out.

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function Section({ title, children, tone = "white" }: { title: string; children: ReactNode; tone?: "white" | "cream" | "gold" }) {
  const bg = tone === "gold" ? "border-gold-line bg-gold-soft" : tone === "cream" ? "border-line bg-side" : "border-line bg-card";
  return (
    <section className={`grid gap-2 rounded-[16px] border p-4 md:p-5 ${bg}`}>
      <h2 className="text-[18px]">{title}</h2>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  const list = items.map((s) => s.trim()).filter(Boolean);
  if (!list.length) return null;
  return <ul className="grid list-disc gap-1 pl-5">{list.map((s, i) => <li key={i}>{s}</li>)}</ul>;
}

function SureBadge({ sure }: { sure: Sure | string }) {
  const tone = sure === "very likely" ? "ok" : sure === "likely" ? "teal" : "neutral";
  return <Badge tone={tone}>{sure}</Badge>;
}

function Retake({ tips }: { tips: string[] }) {
  return tips.filter(Boolean).length ? <Section title="For a clearer look next time" tone="cream"><Bullets items={tips} /></Section> : null;
}

export function ReviewResult({ review, urls }: { review: Review; urls: Record<string, string> }) {
  const a = review.result.answer;
  const frames = review.result.frames;
  const videoUrl = review.result.video_path ? urls[review.result.video_path] ?? null : null;
  const moments = (notes: unknown): Moment[] => arr<{ frame?: unknown; note?: unknown }>(notes)
    .filter((n) => typeof n.frame === "number" && txt(n.note))
    .map((n) => {
      const f = frames[(n.frame as number) - 1];
      return { frame: n.frame as number, note: txt(n.note), atMs: f?.atMs ?? null, frameUrl: f ? urls[f.path] ?? null : null };
    })
    .sort((x, y) => (x.atMs ?? x.frame) - (y.atMs ?? y.frame));
  const stills = frames.filter((f) => urls[f.path]);
  const photos = stills.length ? (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-3">
      {stills.map((f) => (
        <li key={f.path} className="grid gap-1">
          <Photo src={urls[f.path]} alt={f.label} className="aspect-[4/3] w-full rounded-[12px] object-cover" />
          <span className="text-[14px] text-muted">{f.label}</span>
        </li>
      ))}
    </ul>
  ) : null;

  switch (review.kind) {
    case "ride": {
      const r = a as Partial<RideResult>;
      return (
        <div className="grid gap-4">
          {!videoUrl && review.result.video_path && <p className="text-[15px] text-muted">The video plays only for the rider; the stills the AI looked at are below.</p>}
          {txt(r.summary) && <p className="text-[17px]">{txt(r.summary)}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="What went well"><Bullets items={arr(r.went_well)} /></Section>
            <Section title="3 things to work on">
              <ol className="grid gap-3">
                {arr<{ title?: string; why?: string; try_this?: string }>(r.work_on).slice(0, WORK_ON_SHOWN).map((w, i) => (
                  <li key={i} className="grid gap-0.5">
                    <span className="font-semibold">{i + 1}. {txt(w.title)}</span>
                    {txt(w.why) && <span>{txt(w.why)}</span>}
                    {txt(w.try_this) && <span className="text-[15px] text-muted"><strong className="text-ink">Try this:</strong> {txt(w.try_this)}</span>}
                  </li>
                ))}
              </ol>
            </Section>
            <Section title="Rider position"><Bullets items={arr(r.rider_position)} /></Section>
            <Section title="Your horse"><Bullets items={arr(r.horse_notes)} /></Section>
          </div>
          <Section title="Moment by moment">
            <MomentPlayer videoUrl={videoUrl} moments={moments(r.frames)} label="Your ride video" />
          </Section>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "gait": {
      const r = a as Partial<GaitResult>;
      return (
        <div className="grid gap-4">
          <Section title="This is not a diagnosis" tone="gold">
            <GaitWords />
            <p>This never means your horse is fine. <strong>Call your vet if:</strong></p>
            <Bullets items={[...arr<string>(r.call_vet_if), "you are worried, or anything gets worse"]} />
          </Section>
          {txt(r.summary) && <p className="text-[17px]">{txt(r.summary)}</p>}
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Symmetry"><p>{txt(r.symmetry) || "Nothing noted."}</p></Section>
            <Section title="Head nod"><p>{txt(r.head_nod) || "Nothing noted."}</p></Section>
            <Section title="Hip hike"><p>{txt(r.hip_hike) || "Nothing noted."}</p></Section>
          </div>
          <Section title="What to tell your vet" tone="cream"><p>{txt(r.tell_your_vet)}</p></Section>
          <Section title="Frame by frame"><MomentPlayer videoUrl={videoUrl} moments={moments(r.frames)} label="Your gait video" /></Section>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "hoof": {
      const r = a as Partial<HoofResult>;
      return (
        <div className="grid gap-4">
          {photos}
          {txt(r.summary) && <p className="text-[17px]">{txt(r.summary)}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            {arr<{ view?: string; notes?: string[] }>(r.views).map((v, i) => <Section key={i} title={txt(v.view) || `Photo ${i + 1}`}><Bullets items={arr(v.notes)} /></Section>)}
            <Section title="Balance"><p>{txt(r.balance)}</p></Section>
            <Section title="Angles"><p>{txt(r.angles)}</p></Section>
            {arr<string>(r.flares_and_cracks).length > 0 && <Section title="Flares and cracks"><Bullets items={arr(r.flares_and_cracks)} /></Section>}
          </div>
          <Section title="Ask your farrier" tone="cream"><Bullets items={arr(r.ask_your_farrier)} /></Section>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "saddle": {
      const r = a as Partial<SaddleResult>;
      return (
        <div className="grid gap-4">
          {photos}
          {txt(r.summary) && <p className="text-[17px]">{txt(r.summary)}</p>}
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Bridging"><p>{txt(r.bridging)}</p></Section>
            <Section title="Wither clearance"><p>{txt(r.wither_clearance)}</p></Section>
            <Section title="Level seat"><p>{txt(r.level_seat)}</p></Section>
          </div>
          {arr<string>(r.other).length > 0 && <Section title="Also noticed"><Bullets items={arr(r.other)} /></Section>}
          <Section title="Ask your saddle fitter" tone="cream">
            <Bullets items={arr(r.ask_your_fitter)} />
            <p className="text-[15px] text-muted">Photos can&apos;t replace a fitter checking by hand, with the horse moving.</p>
          </Section>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "conformation": {
      const r = a as Partial<ConformationResult>;
      return (
        <div className="grid gap-4">
          {photos}
          {txt(r.summary) && <p className="text-[17px]">{txt(r.summary)}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Strengths"><Bullets items={arr(r.strengths)} /></Section>
            <Section title="Keep an eye on"><Bullets items={arr(r.watch_points)} /></Section>
          </div>
          <Section title="Area by area">
            <dl className="grid gap-2">
              {arr<{ area?: string; note?: string }>(r.by_area).map((b, i) => <div key={i}><dt className="font-semibold">{txt(b.area)}</dt><dd>{txt(b.note)}</dd></div>)}
            </dl>
          </Section>
          {txt(r.caveat) && <p className="text-[15px] text-muted">{txt(r.caveat)}</p>}
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "body_condition": {
      const r = a as Partial<BodyConditionResult>;
      const score = typeof r.score === "number" ? Math.min(HENNEKE_TOP, Math.max(1, r.score)) : null;
      return (
        <div className="grid gap-4">
          {photos}
          <Section title="Body condition estimate">
            <p className="flex flex-wrap items-center gap-3">
              <span className="font-heading text-[40px] font-bold leading-none text-teal-dark">{score ?? "?"}</span>
              <span className="text-[17px]">out of 9 on the Henneke scale</span>
              {r.sure && <SureBadge sure={r.sure} />}
            </p>
            <p className="text-[15px] text-muted">1 is very thin, 5 is moderate (ideal for most horses), 9 is extremely fat.</p>
            {txt(r.reasoning) && <p>{txt(r.reasoning)}</p>}
          </Section>
          <Section title="The six places the score looks at">
            <dl className="grid gap-2 md:grid-cols-2">
              {arr<{ area?: string; note?: string }>(r.by_area).map((b, i) => <div key={i}><dt className="font-semibold">{txt(b.area)}</dt><dd>{txt(b.note)}</dd></div>)}
            </dl>
          </Section>
          <Section title="Next steps" tone="cream"><Bullets items={arr(r.next_steps)} /></Section>
          <p className="text-[15px] text-muted">{txt(r.caveat) || "A photo can't feel fat cover. Run your hand along the ribs, crest and tailhead to check."}</p>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "breed": {
      const r = a as Partial<BreedResult>;
      return (
        <div className="grid gap-4">
          {photos}
          <Section title="Likely breed or type">
            <ul className="grid gap-2">
              {arr<{ name?: string; sure?: Sure; why?: string }>(r.breeds).map((b, i) => (
                <li key={i} className="grid gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">{txt(b.name)} {b.sure && <SureBadge sure={b.sure} />}</span>
                  {txt(b.why) && <span className="text-[15px] text-muted">{txt(b.why)}</span>}
                </li>
              ))}
            </ul>
          </Section>
          {r.color && (
            <Section title="Coat color">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{txt(r.color.name)} {r.color.sure && <SureBadge sure={r.color.sure} />}</p>
              {txt(r.color.why) && <p className="text-[15px] text-muted">{txt(r.color.why)}</p>}
            </Section>
          )}
          {txt(r.markings) && <Section title="Markings"><p>{txt(r.markings)}</p></Section>}
          <p className="text-[15px] text-muted">{txt(r.caveat) || "Only papers or a DNA test can prove breed."}</p>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
    case "markings": {
      const r = a as Partial<MarkingsResult>;
      const who = new Map((review.result.matched ?? []).map((m) => [m.number, m]));
      const matches = arr<{ horse_number?: number; sure?: Sure; why?: string }>(r.matches).filter((m) => typeof m.horse_number === "number" && who.has(m.horse_number));
      return (
        <div className="grid gap-4">
          {photos}
          <Section title="Which of your horses this could be">
            {matches.length ? (
              <ul className="grid gap-2">
                {matches.map((m, i) => {
                  const h = who.get(m.horse_number!)!;
                  return (
                    <li key={i} className="grid gap-0.5 rounded-[12px] border border-line p-3">
                      <span className="flex flex-wrap items-center gap-2 font-semibold"><Link href={`/care/${h.animalId}`}>{h.name}</Link> {m.sure && <SureBadge sure={m.sure} />}</span>
                      {txt(m.why) && <span className="text-[15px]">{txt(m.why)}</span>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>None of your horses looks like a clear match. {who.size === 0 ? "You have no horses on file to compare with yet." : "Writing each horse's markings on its record helps."}</p>
            )}
          </Section>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Color"><p>{txt(r.color)}</p></Section>
            <Section title="Face"><Bullets items={arr(r.face)} /></Section>
            <Section title="Legs">
              <dl className="grid gap-1">{arr<{ leg?: string; marking?: string }>(r.legs).map((l, i) => <div key={i} className="flex gap-2"><dt className="font-semibold">{txt(l.leg)}:</dt><dd>{txt(l.marking)}</dd></div>)}</dl>
            </Section>
            {arr<string>(r.other).length > 0 && <Section title="Other marks"><Bullets items={arr(r.other)} /></Section>}
          </div>
          <p className="flex items-start gap-2 text-[15px] text-muted"><Icon name="alert" className="mt-0.5 shrink-0" />{txt(r.caveat) || "Markings can match more than one horse. A microchip scan is the sure way to identify a horse."}</p>
          <Retake tips={arr(r.retake_tips)} />
        </div>
      );
    }
  }
}
