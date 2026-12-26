# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Commands

Git runs on the host. pnpm and the project scripts run in the DevContainer:

```bash
devcontainer up --workspace-folder .
devcontainer exec --workspace-folder . pnpm install --frozen-lockfile
devcontainer exec --workspace-folder . pnpm run buildTS
devcontainer exec --workspace-folder . pnpm test
devcontainer exec --workspace-folder . pnpm exec biome ci .
```

`__tests__/CLI.spec.ts` runs `esm/CLI.js`. Run `pnpm run buildTS` before `pnpm test`.
