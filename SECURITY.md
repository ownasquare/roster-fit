# Security policy

## Supported version

Security fixes currently target the latest commit on `main`.

## Report a vulnerability

Open a GitHub security advisory for the public repository. Do not include real
volunteer rosters, names, contact information, credentials, or access details
in a public issue.

## Data and trust boundary

Roster Fit:

- processes source text in browser memory;
- makes no application network request;
- uses no account, credential, analytics, telemetry, local storage, session
  storage, database, or paid provider;
- constructs result content with text nodes rather than source HTML;
- neutralizes spreadsheet formula prefixes in CSV cells; and
- never mutates the source text.

The browser still loads the locally served application files. A user should
run code from a trusted checkout and review the proposed roster before
sharing it.

## Product boundary

The solver considers only named shifts, time windows, seat capacity,
availability, and user-supplied assignment limits. It does not evaluate
fitness, reliability, identity, protected characteristics, merit, safety,
credentials, background checks, or future opportunity.

Do not paste secrets, authentication material, protected case notes, medical
information, or unnecessary personal data. Use the minimum names or internal
labels needed for coordinator review.
