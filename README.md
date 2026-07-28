# Roster Fit

Turn one readable block of volunteer shifts and availability into a proposed
maximum-coverage roster. Roster Fit runs entirely in your browser, balances
assignment counts after filling as many seats as possible, and keeps every
open seat visible.

Roster Fit is a local open-source experiment. It has no hosted service,
account, analytics, volunteer database, messaging, or credential requirement.

## Try it locally

Requirements: Node.js 20 or newer and npm.

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5177`.

The direct workflow is:

1. Select the existing text and paste your shifts and volunteers.
2. Press **Build fair roster** or `Command/Ctrl + Enter`.
3. Review the inline roster and any open seats.

CSV download is optional and appears only after the inline result exists.

## Text format

```text
Shifts
Food pantry AM | 2026-08-03 09:00-11:00 | 2
Food pantry PM | 2026-08-03 11:00-13:00 | 2

Volunteers
Aisha | 2026-08-03 09:00-13:00 | 2
Marco | 2026-08-03 09:00-11:00 | 1
Nia | 2026-08-03 11:00-13:00 | 1
```

- A shift row is `name | YYYY-MM-DD HH:MM-HH:MM | required seats`.
- A volunteer row is
  `name | YYYY-MM-DD HH:MM-HH:MM | maximum assignments`.
- Separate multiple availability windows with `;`.
- Assignment limits default to `1` when omitted.

See [the full data contract](docs/roster-fit/data-contract.md).

## What “fair” means here

Roster Fit first maximizes filled seats. Among maximum-coverage results, it
minimizes avoidable differences in assignment counts and uses stable
source-order tie-breaking.

It does not evaluate merit, identity, reliability, protected traits, future
opportunity, or whether someone should volunteer. A coordinator must review
the proposed roster before sharing or using it.

## Commands

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run audit
npm run validate
```

Playwright is the E2E harness. The app uses vanilla JavaScript rather than
React, so Cypress component testing is not applicable.

## Local data boundary

Source text remains in browser memory. Roster Fit does not upload, persist,
track, message, recruit, rank, credential, background-check, discipline, pay,
or evaluate volunteers.

Read [SECURITY.md](SECURITY.md) before processing sensitive operational data.

## Project status

- Local product and validation evidence are documented under
  [`docs/roster-fit`](docs/roster-fit).
- Hosted proof: none.
- Production proof: none.
- Provider proof: none.
- Payment proof: none.
- Demand proof: none; public pain and workaround research qualified the local
  experiment only.
- Monetization: hypothesis only.

## License

MIT. See [LICENSE](LICENSE).
