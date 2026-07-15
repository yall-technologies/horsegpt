# Instructions for Grok (this bridge)

When the user asks you to write project artifacts for Cursor / HorseGPT / ANDY:

## Default write targets

1. **Drafts & agent output** → `~/Documents/Projects/Main/HorseGPT/_generated/grok/`
   - Fresh review: `inbox/`
   - Ready for user promote: `outbox/`
   - Charters: `charters/`
   - Kanban: `kanban/`
   - Skills: `skills/`
2. **ANDY OS living docs** → `~/ai/andy/` (and mirror draft under `charters/`)
3. **Never** silently edit:
   - `HorseGPT/**/*.md` outside `_generated/`
   - `_system/**`
   - `New Project Setup/**`
   - Live master: `YALLS-HORSEGPT-COMPLETE-MASTER-SYSTEM.md`  
     → put proposals in `outbox/` instead

## After writing

- Print the **absolute path** of every file written.
- Mention promote if the user will want it in a numbered folder:
  `…/scripts/promote.sh <rel> <dest>`
- Prefer one clear path over scattering duplicates (unless user asked for mirror to `~/ai/andy`).

## Shortcuts valid on this Mac

- `~/Projects/HorseGPT` → HorseGPT root
- `~/ai/grok-bridge` → this grok zone
