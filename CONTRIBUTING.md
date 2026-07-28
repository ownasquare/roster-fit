# Contributing

Roster Fit welcomes small, evidence-backed changes that preserve its bounded
local workflow.

## Development

```bash
npm ci
npm run dev
```

Before opening a change:

```bash
npm run format
npm run validate
npm run test:e2e
```

## Product constraints

- Preserve maximum coverage as the first objective.
- Keep fairness limited to assignment-count balance after coverage.
- Never infer volunteer merit, reliability, identity, protected traits, or
  suitability.
- Keep source text in browser memory with no telemetry or persistence.
- Preserve the direct focus/select plus submit path and inline result.
- Add no redundant Continue, Next, confirmation, navigation, mode, setup,
  account, credential, settings, or result-opening action.
- Use Playwright for E2E. This repository is not React, so Cypress component
  testing is not applicable.

Add failing tests before implementation and use synthetic roster data only.
