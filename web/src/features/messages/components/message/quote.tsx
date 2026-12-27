import type { ReplyTo } from "../../domain/types";

export function Quote({ reply }: { reply: ReplyTo }) {
  const inside = reply.id ? <><span className="sr-only">Answering </span><span className="font-semibold">{reply.name}</span><span className="line-clamp-2 long-text" data-no-translate>{reply.body}</span></> : <span>That message was removed.</span>;
  const look = "grid border-l-[3px] border-teal pl-2 text-[14.5px] text-muted no-underline";
  return reply.id ? <a href={`#m-${reply.id}`} className={look}>{inside}</a> : <div className={look}>{inside}</div>;
}
