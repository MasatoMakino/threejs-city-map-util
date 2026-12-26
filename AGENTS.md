# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Commands

Git runs on the host. npm and the project scripts run in the DevContainer:

```bash
devcontainer up --workspace-folder .
devcontainer exec --workspace-folder . npm ci
devcontainer exec --workspace-folder . npm run buildTS
devcontainer exec --workspace-folder . npm test
devcontainer exec --workspace-folder . npx biome ci .
```

`__tests__/CLI.spec.ts` runs `esm/CLI.js`. Run `npm run buildTS` before `npm test`.
