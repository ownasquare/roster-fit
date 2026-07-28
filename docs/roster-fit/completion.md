# Roster Fit completion evidence

## Scope

- Claim: `20260727T174634-0700-lane17-roster-fit`
- App path:
  `/Users/fortunevieyra/Documents/Github/ai-projects/factory-apps/lane-17/roster-fit`
- Reserved repository: `ownasquare/roster-fit`
- Proof classification: `local_open_source_experiment`

## Product contract

One pasted shift-and-availability block becomes one inline proposed roster.
The solver maximizes filled seats before minimizing avoidable
assignment-count imbalance. Every open seat remains visible. The coordinator
must review before use or sharing.

## Interaction contract

The direct loaded-page path is focus/select plus submit. Results render inline.
CSV download is optional after success. There is no redundant continuation,
confirmation, navigation, setup, account, credential, settings, mode, theme,
or result-opening action.

## Validation status

- Clean install: `npm ci` passed with 126 packages audited and zero
  vulnerabilities.
- Static and unit gate: `npm run validate` passed format, lint, strict
  JavaScript types, 35 Vitest checks, production build, and the local-first
  release audit.
- Browser gate: all 18 Playwright cases passed across phone, tablet, and
  desktop in automatic light and dark appearance.
- Accessibility and resilience: axe reported zero violations; keyboard
  submission, friendly invalid-input recovery, external-network blocking,
  console/page-error checks, and horizontal-overflow checks passed.
- Workflow and artifact: the real browser path rendered the roster inline and
  downloaded a CSV that Playwright read back for expected assignments,
  open-seat rows, and the coordinator-review status.
- Visual inspection: all six final screenshots under `proof/browser/` were
  inspected after the final successful browser run. No remaining clipping,
  contrast, hierarchy, focus, or result-visibility defect was observed.
- Release gates: the high-severity dependency audit found zero
  vulnerabilities; the scoped source-secret scan found no credential
  signatures; dependency licenses were MIT, Apache-2.0, MPL-2.0, ISC, or BSD;
  package dry-run, tarball install, and loopback HTTP readback passed.
- Performance bound: the parser limits each run to 500 total seats, with a
  boundary test, so the local matching workload remains responsive.

The machine-readable receipt is `proof/release-validation.json`. Node emitted
an inherited `NO_COLOR`/`FORCE_COLOR` Playwright environment warning; it was
triaged as harness output rather than an app warning and was not suppressed.

## Commit evidence

The coherent validated `main` commit is recorded by the publisher receipt,
immutable completed-app registry record, and central closeout handoff so this
in-repository document does not create a self-referential SHA.

## Push evidence

Pending the authorized publication helper at this documentation checkpoint.
No hosted application infrastructure or GitHub Pages deployment is planned.

## Proof fields

- Hosted proof: none.
- Production proof: none.
- Provider proof: none.
- Payment proof: none.
- Demand proof: none; qualification used public pain and workaround evidence
  only.
