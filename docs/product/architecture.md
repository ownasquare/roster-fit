# Architecture

Roster Fit is a static, local-first Vite application with four focused runtime
modules.

## Runtime flow

```text
one text surface
  -> strict bounded parser
  -> temporal eligibility graph
  -> maximum-flow plus count-balance costs
  -> inline proposed roster
  -> optional safe CSV
```

## Module boundaries

- `src/parser.js` owns grammar, date/time normalization, uniqueness, bounds,
  and stable input errors.
- `src/scheduler.js` owns eligibility, capacity, assignment limits, maximum
  coverage, count-balance costs, and deterministic result ordering.
- `src/export.js` owns CSV serialization, formula neutralization, and the
  download filename.
- `src/main.js` owns browser state, friendly copy, safe DOM rendering,
  keyboard submit, and download activation.

No runtime module owns an account, network client, persistence adapter,
telemetry endpoint, volunteer profile, or message delivery.

## Optimization objective

The graph creates capacity-constrained paths from volunteer assignment slots
to eligible shift seats. The solver:

1. maximizes total flow, which maximizes filled seats;
2. assigns increasing cost to later slots for the same volunteer, which
   discourages avoidable count imbalance; and
3. uses source-order costs and stable traversal to make equivalent results
   deterministic.

Unit tests include a counterexample where naive greedy assignment loses
coverage.

## Trust and failure model

Malformed or oversized input fails before graph construction. The browser maps
stable internal error kinds to short recovery sentences. No stack trace or
source row is exposed in the UI. Rendering uses `textContent`.

The proposed roster is operational assistance, not an automated volunteer
decision. A coordinator must review availability interpretation, travel,
skills, access, safety, breaks, and local policies.
