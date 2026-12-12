import type {
  ChatRequest,
  ChatResult,
  ModelChoice,
  ModelPrice,
  Provider,
  Task,
  UsageRecord,
  UsageStore,
} from './types.ts';

export class BudgetExceededError extends Error {
  constructor(spent: number, cap: number) {
    super(`Monthly AI budget reached: $${spent.toFixed(2)} spent of a $${cap.toFixed(2)} cap. No model was called.`);
  }
}

export class UnpricedModelError extends Error {
  constructor(choice: ModelChoice) {
    super(
      `No price is set for ${choice.provider}:${choice.model}. Add it to the price list (use 0 for free or flat-rate models) so the budget cap can count it.`,
    );
  }
}

export class AllModelsFailedError extends Error {
  readonly attempts: string[];
  constructor(task: Task, attempts: string[]) {
    super(`Every model for "${task}" failed: ${attempts.join(' | ')}`);
    this.attempts = attempts;
  }
}

export interface GatewayOptions {
  providers: Provider[];
  /** Ordered model list per task. The first one is tried first; the rest are fallbacks. */
  routes: Partial<Record<Task, ModelChoice[]>>;
  /** Key is "provider:model". */
  prices: Record<string, ModelPrice>;
  /** Hard monthly cap in US dollars. */
  monthlyCapUsd: number;
  usage: UsageStore;
  /** Per-call time limit. */
  timeoutMs?: number;
  now?: () => Date;
}

export interface Gateway {
  chat(task: Task, request: ChatRequest): Promise<ChatResult>;
  routeFor(task: Task): ModelChoice[];
}

export function priceKey(c: ModelChoice): string {
  return `${c.provider}:${c.model}`;
}

export function costOf(price: ModelPrice, inputTokens: number, outputTokens: number): number {
  return (inputTokens * price.inputPerMillion + outputTokens * price.outputPerMillion) / 1_000_000;
}

export function createGateway(opts: GatewayOptions): Gateway {
  const byName = new Map(opts.providers.map((p) => [p.name, p]));
  const now = opts.now ?? (() => new Date());
  const timeoutMs = opts.timeoutMs ?? 60_000;

  // Fail at start-up, not mid-request, if settings name a provider that isn't set up or a model with no price.
  for (const [task, choices] of Object.entries(opts.routes)) {
    for (const c of choices ?? []) {
      if (!byName.has(c.provider)) throw new Error(`Settings for "${task}" name provider "${c.provider}", which isn't set up.`);
      if (!opts.prices[priceKey(c)]) throw new UnpricedModelError(c);
    }
  }

  return {
    routeFor(task: Task): ModelChoice[] {
      return opts.routes[task] ?? [];
    },

    async chat(task: Task, request: ChatRequest): Promise<ChatResult> {
      const choices = opts.routes[task] ?? [];
      if (choices.length === 0) throw new Error(`No model is set for the "${task}" job. Set HGPT_MODEL_${task.toUpperCase()}.`);

      const spent = await opts.usage.monthToDateUsd(now());
      if (spent >= opts.monthlyCapUsd) throw new BudgetExceededError(spent, opts.monthlyCapUsd);

      const attempts: string[] = [];
      for (const [i, choice] of choices.entries()) {
        const provider = byName.get(choice.provider)!;
        const price = opts.prices[priceKey(choice)]!;
        const started = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const reply = await provider.chat(choice.model, request, controller.signal);
          const latencyMs = Date.now() - started;
          const costUsd = costOf(price, reply.inputTokens, reply.outputTokens);
          await opts.usage.record(usageRow(task, choice, reply.inputTokens, reply.outputTokens, costUsd, latencyMs, true));
          return { ...reply, provider: choice.provider, model: choice.model, costUsd, latencyMs, fallbacks: i };
        } catch (err) {
          const latencyMs = Date.now() - started;
          const message = (err as Error).message;
          attempts.push(`${priceKey(choice)} -> ${message}`);
          await opts.usage.record(usageRow(task, choice, 0, 0, 0, latencyMs, false, message));
          // Any failure moves on to the next model in the list. Each failure is logged so the admin dashboard shows it.
        } finally {
          clearTimeout(timer);
        }
      }
      throw new AllModelsFailedError(task, attempts);

      function usageRow(
        t: Task,
        c: ModelChoice,
        inputTokens: number,
        outputTokens: number,
        costUsd: number,
        latencyMs: number,
        ok: boolean,
        error?: string,
      ): UsageRecord {
        return { at: now().toISOString(), task: t, provider: c.provider, model: c.model, inputTokens, outputTokens, costUsd, latencyMs, ok, error };
      }
    },
  };
}

/** Keeps usage in memory. Good for tests; production uses the file or database store. */
export function memoryUsageStore(): UsageStore & { rows: UsageRecord[] } {
  const rows: UsageRecord[] = [];
  return {
    rows,
    async monthToDateUsd(at: Date) {
      const month = at.toISOString().slice(0, 7);
      return rows.filter((r) => r.at.startsWith(month)).reduce((sum, r) => sum + r.costUsd, 0);
    },
    async record(entry: UsageRecord) {
      rows.push(entry);
    },
  };
}
