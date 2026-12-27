import { Part } from "@core/desk/bits";
import { liveNumbers } from "@core/policy/live";
import { CrmFrame } from "./crm-frame";
import { MessageForm } from "./message-form";
import { PastMessages } from "./past-messages";

export async function MessagePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const query = await searchParams;
  return (
    <CrmFrame asked={query.page} tab="message" title="Message followers" sub="One message to the grown-ups who follow your page." needs="message">
      {async (page) => {
        const { crm_broadcasts_per_day: perDay } = await liveNumbers(["crm_broadcasts_per_day"]);
        return (
          <>
            <p>Every grown-up who follows your page gets it, except people you marked Do not contact and people who turned these notices off. It shows in HorseGPT only: no text or email goes out. {perDay ? `Most you can send in a day: ${perDay}.` : "Messages are paused for now, so none can be sent."}</p>
            {perDay > 0 && <Part id="write" title="Write it"><MessageForm page={page} /></Part>}
            <Part id="sent" title="Sent before"><PastMessages page={page.id} /></Part>
          </>
        );
      }}
    </CrmFrame>
  );
}
