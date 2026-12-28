import { getTz } from "@core/config/tz";
import { Rows } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { Listing } from "@core/desk/listing";
import { pastMessages } from "../data/broadcasts";

export async function PastMessages({ page }: { page: string }) {
  const [sent, tz] = await Promise.all([pastMessages(page), getTz()]);
  return (
    <Listing state={sent.state} count={sent.rows.length} what="Your sent messages" icon="chat" empty="No messages sent yet" hint="Write one above to tell your followers about a sale, a clinic or a change in hours.">
      <Rows label="Sent messages, newest first">
        {sent.rows.map((m) => (
          <li key={m.id} className="grid gap-1 p-4">
            <h3 className="text-[18px] long-text">{m.title ?? "Message"}</h3>
            <p className="whitespace-pre-wrap long-text">{m.body}</p>
            <p className="text-[14.5px] text-muted">{dayOf(m.sent_at ?? m.created_at, tz)}. People who got it: {m.reached.toLocaleString("en-US")}.</p>
          </li>
        ))}
      </Rows>
    </Listing>
  );
}
