import "server-only";

// Research memory (Kinnon 2026-12-16: "save those responses in our database so it pulls from our info").
// Every web search the chat runs is saved: the pages (link, title, short extract, when checked) in
// horsegpt.web_sources, and the search itself in horsegpt.web_searches with a reuse window. The same search
// inside its window is answered from what we saved, with no new web search. Windows come from the kind of
// question: news 1 day, standings 7 days, past winners and results 30 days, rules 30 days, other 7 days.
// Tables and functions: web/supabase/migrations/20261216160000_horsegpt_research_memory.sql (server-only doors).

export type RefreshClass = "news" | "standings" | "final_result" | "rulebook" | "reference" | "other";
