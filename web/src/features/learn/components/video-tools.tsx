import { LIMITS, TOPICS } from "@/lib/learn-core";
import { Fold } from "./fold";
import { QuickForm } from "./quick-form";
import { ReportItem } from "./report-item";
import { editVideo } from "../actions/teach";

/** Change your own video's words, or report somebody else's. */
export async function VideoTools({ id, title, about, topic, mine }: { id: string; title: string; about: string; topic: string; mine: boolean }) {
  if (!mine) return <ReportItem kind="video" id={id} what="this video" />;
  return (
    <Fold label="Change the video's words" icon="pencil">
      <p className="text-[15px] text-muted">If this video is shared with everyone, changing it sends it back to a HorseGPT editor for a check.</p>
      <QuickForm action={editVideo} hidden={{ id }} label="Save video" variant="secondary" keep>
        <div className="field"><label htmlFor={`vt-${id}`}>Video name</label>
          <input id={`vt-${id}`} name="title" className="input" maxLength={LIMITS.title} defaultValue={title} required /></div>
        <div className="field"><label htmlFor={`va-${id}`}>About it</label>
          <textarea id={`va-${id}`} name="about" rows={3} maxLength={LIMITS.about} className="input resize-y py-3" defaultValue={about} /></div>
        <div className="field"><label htmlFor={`vp-${id}`}>Topic</label>
          <select id={`vp-${id}`} name="topic" className="input" defaultValue={topic}>{TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      </QuickForm>
    </Fold>
  );
}
