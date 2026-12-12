# 0002. One AI layer that works with any model

Date: 2026-12-12. Made by: Claude, following Kinnon's rule that nothing is tied to one AI company.

## Decision
- All AI calls go through `packages/ai`. No other code talks to a model directly.
- It speaks the OpenAI chat format (OpenRouter, Ollama, OpenAI, xAI and most others) and Anthropic's format.
- Which model does which job (answer, grade, council, cheap) is a setting: `HGPT_MODEL_ANSWER=provider:model,backup:model`.
- Every model needs a price in settings, or the app refuses to start. Flat-rate plans use 0.
- A hard monthly cap (`HGPT_MONTHLY_AI_CAP_USD`) stops all calls once reached. Default is 0: no calls until Kinnon sets it.
- Every call is logged with cost and time for the admin dashboard.

## Why
Swapping models becomes a settings change, not a code change. The cap means a bug can't run up a bill.
