# Grok ↔ Cursor Bridge

This folder is **Grok’s write zone** inside HorseGPT. Cursor opens the same tree. No cloud sandbox required — everything is on your Mac.

## Paths (this machine)

| What | Path |
|------|------|
| Cursor / Main system | `~/Documents/Projects/Main` |
| HorseGPT project | `~/Documents/Projects/Main/HorseGPT` |
| **Grok writes here** | `…/HorseGPT/_generated/grok/` |
| ANDY OS home | `~/ai/andy/` |
| Short link to HorseGPT | `~/Projects/HorseGPT` → real project |
| Short link to this zone | `~/ai/grok-bridge` → this folder |

## Layout

```
_generated/grok/
  inbox/      ← fresh drops for you to review
  outbox/     ← staged “ready to promote” into real folders
  charters/   ← ANDY OS / org charters (drafts)
  kanban/     ← cards, ledgers, reconciliation
  skills/     ← skill files Grok authors
  exports/    ← zip bundles (latest.zip pointer)
  scripts/    ← status / watch / export / promote
```

## Ownership (matches Main `AGENTS.md`)

| Zone | Who writes |
|------|------------|
| `_generated/grok/**` | Grok (free: md, json, scripts) |
| `~/ai/andy/**` | Grok drafts + you promote |
| HorseGPT `*.md` outside `_generated/` | **You** — promote with `promote.sh` |
| `_system/`, templates | You only |

Grok does **not** silently overwrite your charters in numbered folders. It writes here; you promote.

## Cursor setup (once)

1. Open folder in Cursor:
   ```bash
   cursor ~/Documents/Projects/Main
   # or just HorseGPT:
   cursor ~/Projects/HorseGPT
   ```
2. Optional: terminal watcher so you see drops live:
   ```bash
   ~/Projects/HorseGPT/_generated/grok/scripts/grok-watch.sh
   ```
3. When Grok says “file written”, Cursor’s file tree updates automatically. If a buffer looks stale: **Cmd+Shift+P → Reload Window**.

## Commands you’ll use

```bash
ZONE=~/Projects/HorseGPT/_generated/grok/scripts

$ZONE/grok-status.sh          # what’s in the zone
$ZONE/grok-watch.sh           # live change feed + macOS notify
$ZONE/grok-export.sh          # zip entire zone → exports/
$ZONE/grok-export.sh charters kanban --name andy-pack
$ZONE/promote.sh outbox/foo.md 03-product/
$ZONE/promote.sh charters/ANDY-OS.md ~/ai/andy/ANDY-OS.md
```

## What to tell Grok

Examples that land cleanly in this zone:

- “Write the current ANDY OS charter to `_generated/grok/charters/ANDY-OS.md` and copy to `~/ai/andy/ANDY-OS.md`”
- “Update the master system **proposal** in `_generated/grok/outbox/` (do not touch the live master md)”
- “Create the next kanban cards in `_generated/grok/kanban/` from the reconciliation ledger”
- “Bundle latest charters + kanban into exports”

## Agent org workflow

```
You (Kinnon)  ←→  Grok (this zone)  ←→  Cursor (same files)
       ↑                                      ↓
   promote.sh                         edit / commit / ship
```

Tom / Andy / other agents: same rule — **write under `_generated/`**, you promote into the numbered tree when it survives review.
