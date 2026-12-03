# AGENTS.md

## Project
GameHub is a local-first Windows gaming hub built with Electron, React and TypeScript. Use pnpm.

## Rules
- Inspect relevant files yourself before making changes. Never ask the user to paste code you can access.
- Read README.md and docs/ARCHITECTURE.md when needed. Read docs/DEVICE_HUB.md for Device Hub tasks.
- Follow existing architecture, coding patterns and security rules.
- Keep changes small and focused. Avoid unnecessary refactoring and dependencies.
- Keep the app local-first. Do not add cloud services or external APIs without approval.
- Never make destructive system changes without approval.
- Do not modify generated files, node_modules or release outputs unless required.
- Never assume something works without verifying it.

## Verification
Run relevant checks after changes:
- pnpm typecheck
- pnpm build

Report changed files, verification results and known issues honestly.