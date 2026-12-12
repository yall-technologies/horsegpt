import type { ChatRequest, Provider, ProviderReply } from './types.ts';

export class ProviderError extends Error {
  readonly provider: string;
  readonly status: number | undefined;
  readonly retryable: boolean;
  constructor(provider: string, message: string, status?: number) {
    super(`${provider}: ${message}`);
    this.provider = provider;
    this.status = status;
    // 408 timeout, 429 rate limit and 5xx are worth trying the next model for. 4xx auth errors are not.
    this.retryable = status === undefined || status === 408 || status === 429 || status >= 500;
  }
}

type FetchLike = typeof fetch;

export interface OpenAICompatibleOptions {
  name: string;
  /** For example https://openrouter.ai/api/v1, http://localhost:11434/v1 (Ollama), https://api.openai.com/v1 */
  baseUrl: string;
  apiKey?: string;
  extraHeaders?: Record<string, string>;
  fetchImpl?: FetchLike;
}

/**
 * Works with any service that speaks the OpenAI chat-completions format:
 * OpenRouter, Ollama, OpenAI, xAI, Groq, Together, Vercel AI Gateway and others.
 */
export function openAICompatible(opts: OpenAICompatibleOptions): Provider {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl.replace(/\/+$/, '');
  return {
    name: opts.name,
    async chat(model: string, req: ChatRequest, signal?: AbortSignal): Promise<ProviderReply> {
      const body: Record<string, unknown> = {
        model,
        messages: req.messages,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0,
      };
      if (req.json) body.response_format = { type: 'json_object' };
      const headers: Record<string, string> = { 'content-type': 'application/json', ...opts.extraHeaders };
      if (opts.apiKey) headers.authorization = `Bearer ${opts.apiKey}`;
      let res: Response;
      try {
        res = await doFetch(`${base}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal });
      } catch (err) {
        throw new ProviderError(opts.name, `network error: ${(err as Error).message}`);
      }
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        throw new ProviderError(opts.name, `HTTP ${res.status} ${detail}`, res.status);
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw new ProviderError(opts.name, 'reply had no message text', 502);
      return {
        text,
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
      };
    },
  };
}

export interface AnthropicOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
}

/** Anthropic's Messages API, for when a Claude model is the one chosen in settings. One option among many. */
export function anthropic(opts: AnthropicOptions): Provider {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = (opts.baseUrl ?? 'https://api.anthropic.com').replace(/\/+$/, '');
  return {
    name: 'anthropic',
    async chat(model: string, req: ChatRequest, signal?: AbortSignal): Promise<ProviderReply> {
      const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const messages = req.messages.filter((m) => m.role !== 'system');
      const body: Record<string, unknown> = {
        model,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0,
        messages,
      };
      if (system) body.system = req.json ? `${system}\n\nReply with one JSON object and nothing else.` : system;
      let res: Response;
      try {
        res = await doFetch(`${base}/v1/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify(body),
          signal,
        });
      } catch (err) {
        throw new ProviderError('anthropic', `network error: ${(err as Error).message}`);
      }
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        throw new ProviderError('anthropic', `HTTP ${res.status} ${detail}`, res.status);
      }
      const data = (await res.json()) as {
        content?: { type: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
      return { text, inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 };
    },
  };
}

/** A scripted provider for tests and dry runs. It never calls the network. */
export function scripted(name: string, replies: (req: ChatRequest, model: string) => string | Error): Provider {
  return {
    name,
    async chat(model: string, req: ChatRequest): Promise<ProviderReply> {
      const out = replies(req, model);
      if (out instanceof Error) throw out;
      const words = (s: string) => Math.ceil(s.split(/\s+/).filter(Boolean).length * 1.3);
      return { text: out, inputTokens: words(req.messages.map((m) => m.content).join(' ')), outputTokens: words(out) };
    },
  };
}
