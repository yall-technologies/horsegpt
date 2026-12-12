# 0001. Build v1 in TypeScript on this repo's develop branch

Date: 2026-12-12. Made by: Claude, as a reversible default. Kinnon can overrule.

## Decision
- HorseGPT v1 is TypeScript, in this repo (`horsegpt`), on the `develop` branch. `main` is untouched.
- The Rust/Axum backend moves to `reference/rust-backend` and the old Supabase files to `reference/supabase-v0`. Nothing is deleted.
- Core logic (AI layer, answers, ledger, evals, council) has no outside packages and runs on plain Node 24+.

## Why
- The Dec 11 playbook (kinnon-game-plan D1) and the Dec 12 improved plan both pick TypeScript, Next.js, Supabase and Vercel.
- One language from database to screen means one AI or one person can work on all of it.
- No outside packages in the core means nothing to install, nothing to break, nothing to audit.

## What would change this
Kinnon says Rust. Then the core packages are the spec: their tests describe exactly what the Rust version must do.
