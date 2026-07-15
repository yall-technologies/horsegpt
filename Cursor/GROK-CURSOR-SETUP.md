# Cursor ↔ Grok — setup card

Keep this open the first week. After that, muscle memory takes over.

## One-time

```bash
# 1) Open the portfolio (or HorseGPT alone)
cursor ~/Documents/Projects/Main

# 2) Confirm the bridge
~/Projects/HorseGPT/_generated/grok/scripts/grok-status.sh
```

You should see paths under `_generated/grok/` and shortcuts:

- `~/Projects/HorseGPT`
- `~/ai/grok-bridge`

## Daily loop

1. **Ask Grok** in this chat (or any Grok session with workspace access):
   - “Drop X into the grok zone”
2. **In Cursor**: open `_generated/grok/inbox` or the path Grok reports.
3. **Review** → promote when good:
   ```bash
   ~/Projects/HorseGPT/_generated/grok/scripts/promote.sh \
     outbox/something.md 03-product/
   ```
4. Optional watcher in a Cursor terminal tab:
   ```bash
   ~/Projects/HorseGPT/_generated/grok/scripts/grok-watch.sh
   ```

## Why `_generated/grok`?

Main’s rule: agents own `_generated/` and JSON; you own the `.md` charter/docs tree. Grok writes safely here; nothing overwrites HorseGPT product docs until you promote.

## Hand phrases for Grok

| You say | Grok does |
|---------|-----------|
| “Charter to ANDY OS” | Writes `charters/ANDY-OS.md` + `~/ai/andy/ANDY-OS.md` |
| “Master system update proposal” | Draft in `outbox/`, never the live master file |
| “Kanban from ledger” | Cards under `kanban/` |
| “New skill” | File under `skills/` |
| “Bundle for Cursor” | Zip via `grok-export.sh` → `exports/latest.zip` |

## If something feels disconnected

```bash
# Status
~/Projects/HorseGPT/_generated/grok/scripts/grok-status.sh

# Re-open the right root
cursor ~/Documents/Projects/Main
```

Full detail: `HorseGPT/_generated/grok/README.md`
