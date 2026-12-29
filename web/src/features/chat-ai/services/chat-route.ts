import { quotaBlock, saveBlock } from "../domain/chat-limit";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import type { ModelMessage, ToolSet } from "@core/ai/sdk-types";
import { supabaseServer, getMe, type Me } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { streamAnswer, wholeAnswer, NoModelAvailable, noAiNow, presetLabels } from "@core/ai";
import { giveBack } from "@core/policy/give-back";
import type { Citation } from "../domain/chat-types";
import { buildTools, type Action } from "./build-tools";
import { appHelpFor } from "../domain/app-help";
import { livePrompt } from "@core/ai/prompts";
import { careFactsFor } from "./care-facts-for";
import { savedResearchFor } from "./saved-research-for";
import { systemPrompt } from "./system-prompt";
import { intentAction, parseIntent } from "@/lib/market/intent";
import { splitFollowUps } from "../domain/answer-format";
import { citer } from "../domain/source-numbers";
import { isSmallTalk } from "../domain/small-talk";
import { plainTags } from "../domain/plain-tags";
import { FEATURES } from "../domain/chat-tools-shared";
import { tidyCitations } from "../domain/citations";
import { allPages, type ReadPages } from "../domain/pages-read";
import { lookUpFor } from "./look-up-for";
import { lookupKinds } from "./lookup-kinds";
import { learnFacts } from "./learn-facts";
import { withoutUnnamedOwn } from "../domain/own-sources";
import { memberLabel } from "@core/ai/model-route";
import { instructions } from "@core/ai/question-part";
import { monthlyCap, scrubPii, nextProvider, BACKUP_BADGE, checkQuestion, cleanAnswer, guardTools, recordSafety, SafeAnswer } from "@core/ai";
import { appRecordsFor } from "@features/uploads-documents/server";
import { askedAbout } from "@features/uploads-documents/server";
import { aboutMember } from "./about-member";
import { agentTools } from "./agent-tools";
import { horseTools } from "./horse-tools";
import { AGENT_ACTIONS } from "../config/agent-actions";
import { pageNote } from "../domain/page-helper";
import { getLang } from "@core/i18n/server";
import { isLang } from "@core/i18n";
import { getSwitches } from "@core/switches/get-switches";
import { liveNumbers, liveText } from "@core/policy/live";
import { memberLine } from "@core/policy/member-lines";
import { runCenterRouter } from "./center-router-run";
import { HOT_PATH_BUDGET_MS } from "../domain/lane5-limits";
import { scopedToolNames } from "../domain/tool-scope";
import type { Sb } from "../domain/tool-ctx";

// Several searches plus a long answer can take over a minute.

// The longest question is the admin setting chat_question_max_chars.
const BARE_12 = 12;
const BARE_60 = 60;
const BARE_1000 = 1000;
const BARE_2500 = 2500;
const bodyFor = (maxChars: number) => z.object({
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(maxChars),
  model: z.enum(["fast", "deep"]).optional(),
  // true: answer as a stream of JSON lines (the chat screen). Otherwise one JSON reply (scripts, tests).
  stream: z.boolean().optional(),
  // The page the small AI helper was opened on (e.g. "/calendar"): adds what the AI can do there.
  page: z.string().max(200).regex(/^\/[\w\-/[\]]*$/).optional(),
  // What is on that page right now (title, headings, the visible text), so answers are about this page.
  pageContext: z.object({
    title: z.string().max(200).optional(),
    headings: z.array(z.string().max(200)).max(BARE_12).optional(),
    text: z.string().max(BARE_2500).optional(),
  }).optional(),
  confirmHotPath: z.boolean().optional(),
});

const BESIDE = ["open_feature"]; // only puts a button under the answer

const ADMIN_DIAG_MAX_CHARS = 160;
const SECRET_RE = /(?:sk-|key-|AIza|Bearer\s+|api[_-]?key[=:\s]+)\S+/gi;

const ndjson = (lines: unknown[]) => new Response(lines.map((l) => JSON.stringify(l)).join("\n") + "\n",
  { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });

async function errorForMember(e: unknown, isAdmin: boolean): Promise<string> {
  const base = await memberLine(e instanceof NoModelAvailable ? "chat_line_busy" : "chat_line_failed");
  if (!isAdmin) return base;
  const raw = e instanceof Error ? e.message : String(e ?? "");
  const clean = raw.replace(SECRET_RE, "[redacted]").replace(/\s+/g, " ").trim().slice(0, ADMIN_DIAG_MAX_CHARS);
  return clean ? `${base} [${clean}]` : base;
}

// Lines sent while streaming:
//   {type:"meta", conversationId}          first line
//   {type:"step"}                          new model step: drop text shown so far
//   {type:"text", text}                    more answer text
//   {type:"tool", name}                    looking something up (web, registry, rulebooks…)
//   {type:"sources", citations}            sources found so far
//   {type:"done", reply}                   final saved answer (reply.modelLabel = what members see; source numbers are final)
//   {type:"stopped", reply}                the member pressed Stop (POST /api/chat/stop): partial answer, saved
//   {type:"error", error}                  plain-words problem
export async function chatRoute(req: Request, apiOwner?: { userId: string }) {
  const session = apiOwner ? null : await getMe();
  const me: Me | null = apiOwner ? {
    userId: apiOwner.userId, email: "", phone: "", firstName: "", lastName: "", memberNo: 0,
    handle: "", isAdmin: false, setupDone: true, planCode: null,
  } : session;
  if (!me) return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });
  const dials = await liveNumbers(["chat_question_max_chars", "chat_history_messages", "chat_small_talk_letters"] as const);
  const parsed = bodyFor(dials.chat_question_max_chars).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Type a question first (up to ${dials.chat_question_max_chars.toLocaleString("en-US")} characters).` }, { status: 400 });
  const [deviceLang, emergencyWords, smallTalk] = await Promise.all([getLang(), liveText("ai_emergency_words"), liveText("chat_small_talk_words")]);
  const check = checkQuestion(scrubPii(parsed.data.message).text, emergencyWords, deviceLang);
  const message = check.text;
  const isBackupModel = (modelId: string | null) => Boolean(modelId && nextProvider("ollama") && BACKUP_BADGE && modelId.toLowerCase().includes("backup"));
  const choice = parsed.data.model ?? "fast";
  const sb = (apiOwner ? supabaseService() : await supabaseServer()) as Sb | null;
  if (!sb) return NextResponse.json({ error: "Public API is not switched on yet." }, { status: 503 });
  const t0 = Date.now();
  const apiRpc: Record<string, string> = {
    chat_quota: "api_chat_quota", chat_new: "api_chat_new", chat_messages: "api_chat_messages",
    chat_add_message: "api_chat_add_message", chat_stop_clear: "api_chat_stop_clear", chat_stop_check: "api_chat_stop_check",
  };
  const rpc = (name: string, args?: Record<string, unknown>) => sb.rpc(apiOwner ? (apiRpc[name] ?? name) : name, apiOwner ? { p_owner: apiOwner.userId, ...args } : args);

  // Admin "Stop AI" flag: no new answers at all until it is switched back.
  if ((await getSwitches()).stopAi) return NextResponse.json({ error: await memberLine("chat_line_ai_paused") }, { status: 503 });

  // Monthly AI cap (AI_MONTHLY_CAP_USD, default $500, or the admin setting): over it, no new answers.
  if ((await monthlyCap()).paused) return NextResponse.json({ error: await memberLine("chat_line_month_paused") }, { status: 503 });

  const { data: quota } = await rpc("chat_quota");
  { const block = quotaBlock(quota); if (block) return NextResponse.json({ error: block.error }, { status: block.status }); }

  let conversationId = parsed.data.conversationId ?? null;
  if (!conversationId) {
    const { data, error } = await rpc("chat_new", { p_title: message.slice(0, BARE_60) });
    if (error) return NextResponse.json({ error: "Could not start a chat. Try again." }, { status: 500 });
    conversationId = data as string;
  }

  const { data: history, error: histErr } = await rpc("chat_messages", { p_conversation: conversationId });
  if (histErr || (parsed.data.conversationId && (history ?? []).length === 0))
    return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const { error: saveErr } = await rpc("chat_add_message", { p_conversation: conversationId, p_role: "user", p_content: message });
  if (saveErr) { const block = saveBlock(saveErr.message); return NextResponse.json({ error: block.error }, { status: block.status }); }

  after(() => recordSafety(check.events, { userId: me.userId, conversationId, startedAt: t0 }));
  if (check.reply) {
    const reply = { role: "assistant" as const, content: check.reply, citations: [], actions: [], model: null, modelLabel: null };
    await rpc("chat_add_message", { p_conversation: conversationId, p_role: "assistant", p_content: reply.content, p_citations: [], p_actions: [], p_model: null });
    if (!parsed.data.stream) return NextResponse.json({ conversationId, reply });
    return ndjson([{ type: "meta", conversationId }, { type: "done", reply, backup: false }]);
  }

  const reqHost = (req.headers.get("host") ?? "").trim();
  const routed = await runCenterRouter(sb, message, me.userId, me.isAdmin, parsed.data.confirmHotPath === true, reqHost, Boolean(apiOwner), parsed.data.page ?? "").catch(() => null);
  if (routed?.hot && Date.now() - t0 <= (routed.budgetMs ?? HOT_PATH_BUDGET_MS)) {
    const reply = {
      role: "assistant" as const,
      content: routed.confirm ? "Confirm this action before it runs." : "Opening that now.",
      citations: [],
      actions: routed.confirm ? [] : [{ label: "Open", href: routed.href }],
      model: null, modelLabel: null,
      undoId: routed.undoId,
    };
    await rpc("chat_add_message", { p_conversation: conversationId, p_role: "assistant", p_content: reply.content, p_citations: [], p_actions: reply.actions, p_model: null });
    if (!parsed.data.stream) {
      return NextResponse.json({ type: "navigate", href: routed.confirm ? null : routed.href, confirm: routed.confirm, conversationId, reply });
    }
    return ndjson([
      { type: "meta", conversationId },
      { type: "navigate", href: routed.confirm ? null : routed.href, confirm: routed.confirm, undoId: routed.undoId },
      { type: "done", reply, backup: false },
    ]);
  }

  const messages: ModelMessage[] = [
    ...((history ?? []) as { role: "user" | "assistant"; content: string }[]).slice(-dials.chat_history_messages).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: message },
  ];
  const citations: Citation[] = [];
  const actions: Action[] = [];
  const background: Promise<unknown>[] = [];
  const read: ReadPages[] = [];
  const cite = citer(citations);
  // These lookups run side by side. Language: the member's saved setting, else this device's choice.
  // Horse wiki: HorseGPT's saved facts; app records: the horse named by the "Ask about this horse" button.
  const about = askedAbout(message);
  const [prefs, saved, appRecords, mine, care, noGuess] = await Promise.all([
    apiOwner ? Promise.resolve({ data: null }) : sb.rpc("settings_get"),
    savedResearchFor(message, citations).catch(() => null),
    !apiOwner && about ? appRecordsFor(sb, about, cite).catch(() => null) : Promise.resolve(null),
    !apiOwner ? aboutMember(sb, me, cite).catch(() => null) : Promise.resolve(null),
    careFactsFor(message, cite).catch(() => ""),
    livePrompt("chat.no_guess"), // said beside each question, where a model weighs it most
  ]);
  const savedLang = ((Array.isArray(prefs.data) ? prefs.data[0] : prefs.data) as { language?: string | null } | null)?.language;
  const specialistNote = (routed?.specialists ?? []).map((s) => `${s.label}: ${s.prompt}`).join("\n");
  const helpPages = appHelpFor(message);
  const appHelp = helpPages && `\n${await livePrompt("chat.app_help", { pages: helpPages })}`;
  const system = instructions([await systemPrompt(isLang(savedLang) ? savedLang : deviceLang, routed?.off), specialistNote ? `\n${specialistNote}` : ""],
    [parsed.data.page ? pageNote(parsed.data.page, parsed.data.pageContext) : "", appRecords, mine, saved, care, appHelp, noGuess]);
  const usage = { userId: me.userId, conversationId };
  const allowed = scopedToolNames(routed?.tools ?? []);
  const built: ToolSet = apiOwner ? {} : {
    ...buildTools(sb, citations, actions, { question: message, conversationId, background, read, savedFirst: !!saved, userId: me.userId }),
    // "Do it for me": the AI acts in HorseGPT as this member (lib/agent).
    ...horseTools(actions),
    ...agentTools(actions, () => conversationId),
  };
  const tools: ToolSet = guardTools(routed && routed.registryCount > 0
    ? Object.fromEntries(Object.entries(built).filter(([name]) => allowed.has(name)))
    : {}, {
    userId: me.userId, read: [JSON.stringify(parsed.data.pageContext ?? "")], changes: new Set(Object.keys(AGENT_ACTIONS)),
    onStop: (why) => { background.push(recordSafety([{ what: "tool_stopped", details: [why] }], { ...usage, startedAt: t0 })); },
  });
  // Horse wiki: when the answer is done, facts are learned from the pages it read, in one job. Doing it sooner made two
  // jobs share the AI and slowed the answer.
  const learned = async () => {
    await Promise.allSettled(background);
    const { hits, ids } = allPages(read);
    await learnFacts(message, hits, ids, usage);
  };
  // A sentence that is a job to do ("bid $8,000 on lot 12", "sell Dobe") always carries the button that does it.
  const intent = parseIntent(message);
  const intentBtn = intent ? intentAction(intent) : null;
  if (intentBtn) actions.push(intentBtn);
  // A question no AI was there to answer doesn't count against the member's limits.
  const uncount = async (e: unknown) => { if (!apiOwner && noAiNow(e)) await giveBack(me.userId, "question"); };

  // The member sees the admin-named preset (e.g. "HorseGPT Fast") (also what is stored in messages.model, so old chats show it too).
  // The real model id is in ai_usage (admin) and the logs.
  const label = memberLabel(choice, await presetLabels());
  const sourcesOf = (said: string) => tidyCitations(said, withoutUnnamedOwn(citations, mine ?? "", said));
  async function save(raw: string, modelId: string | null) {
    const clean = cleanAnswer(check.first + plainTags(raw, FEATURES, await memberLine("chat_line_general")));
    if (clean.found.length) await recordSafety([{ what: "answer_cleaned", details: clean.found }], { userId: usage.userId, conversationId, model: modelId, startedAt: t0 });
    const { text, citations: used } = sourcesOf(clean.text);
    await rpc("chat_add_message", {
      p_conversation: conversationId, p_role: "assistant", p_content: text,
      p_citations: used, p_actions: actions, p_model: modelId ? label : null,
    });
    return { role: "assistant" as const, content: text, citations: used, actions, model: modelId ? label : null, modelLabel: modelId ? label : null };
  }

  /** Time ran out in the middle: the member is told, and the half-written next questions go. */
  const finishedText = async (text: string, unfinished: boolean) =>
    unfinished ? `${splitFollowUps(text).body.trim()}\n\n${await memberLine("chat_line_unfinished")}` : text.trim();
  const asking = {
    system, messages, tools, choice, usage, job: "chat" as const, beside: BESIDE, kinds: await lookupKinds(tools), lookUp: () => lookUpFor(messages, tools), facts: care,
    sourced: appHelp || parsed.data.page || isSmallTalk(message, smallTalk, dials.chat_small_talk_letters) ? undefined : (text: string) => sourcesOf(text).citations.length > 0,
  };

  if (!parsed.data.stream) {
    try {
      const result = await wholeAnswer(streamAnswer({ ...asking, signal: new AbortController().signal }));
      console.info("chat answer", `${Date.now() - t0}ms`, result.model);
      const reply = await save(await finishedText(result.text, result.unfinished) || await memberLine(actions.length ? "chat_line_ready" : "chat_line_empty"), result.model);
      after(learned);
      return NextResponse.json({ conversationId, reply, backup: isBackupModel(result.model) });
    } catch (e) {
      console.error("chat failed", (e as Error).message);
      await uncount(e);
      if (intentBtn && e instanceof NoModelAvailable) return NextResponse.json({ conversationId, reply: await save(await memberLine("chat_line_button"), null) });
      return NextResponse.json({ conversationId, error: await errorForMember(e, me.isAdmin) }, { status: 503 });
    }
  }

  // The answer is always finished and saved, even when the member leaves the page, locks the phone or presses
  // Stop: next time they open the chat the full answer is there. (Before 2026-12-16 a closed page threw the
  // answer away and left the question with no reply.)
  const stop = new AbortController();
  await rpc("chat_stop_clear", { p_conversation: conversationId }); // a Stop from an earlier answer must not count
  const enc = new TextEncoder();
  let finish: () => void = () => {};
  const finished = new Promise<void>((r) => { finish = r; });
  after(() => finished.then(learned));
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => { try { controller.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch { /* reader gone */ } };
      send({ type: "meta", conversationId });
      if (check.first) send({ type: "text", text: check.first });
      const restart = () => { send({ type: "step" }); if (check.first) send({ type: "text", text: check.first }); };
      const written = new SafeAnswer();
      let sourcesSent = 0;
      // Stop button: another request wrote a row; look about once a second and stop the model (and its cost).
      const watch = setInterval(async () => {
        const { data } = await rpc("chat_stop_check", { p_conversation: conversationId });
        if (data === true) stop.abort();
      }, BARE_1000);
      try {
        let model = "", unfinished = false;
        for await (const ev of streamAnswer({ ...asking, signal: stop.signal })) {
          if (ev.type === "step") { written.restart(); restart(); }
          else if (ev.type === "text") {
            const safe = written.add(ev.text);
            if (safe.redo) restart();
            if (safe.text) send({ type: "text", text: safe.text });
          }
          else if (ev.type === "tool") send({ type: "tool", name: ev.name });
          else if (ev.type === "tool-done" && citations.length > sourcesSent) { sourcesSent = citations.length; send({ type: "sources", citations }); }
          else if (ev.type === "done") ({ model, unfinished } = ev);
        }
        console.info("chat answer", `${Date.now() - t0}ms`, model);
        const said = await finishedText(written.text, unfinished);
        send({ type: "done", reply: await save(said || await memberLine(actions.length ? "chat_line_ready" : "chat_line_empty"), model), backup: isBackupModel(model) });
      } catch (e) {
        if (stop.signal.aborted) {
          // Stopped by the member: keep what was written so far, so the chat reads the same next time.
          const partial = written.text.trim() ? written.text.trim() + "\n\n_(Stopped)_" : "_(Stopped)_";
          const reply = await save(partial, "stopped").catch(() => null);
          if (reply) send({ type: "stopped", reply });
          await rpc("chat_stop_clear", { p_conversation: conversationId });
          console.info("chat stopped", `${Date.now() - t0}ms`);
        } else {
          console.error("chat failed", (e as Error).message);
          await uncount(e);
          if (intentBtn && e instanceof NoModelAvailable) {
            const here = await memberLine("chat_line_button");
            send({ type: "text", text: here });
            send({ type: "done", reply: await save(here, null) });
            return;
          }
          send({ type: "error", error: await errorForMember(e, me.isAdmin) });
        }
      } finally {
        clearInterval(watch);
        try { controller.close(); } catch { /* already closed */ }
        finish();
      }
    },
    cancel() { /* reader gone: keep answering so the reply is saved */ },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
