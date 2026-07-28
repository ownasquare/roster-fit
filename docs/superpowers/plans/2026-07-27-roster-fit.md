# Roster Fit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local browser tool that turns one readable volunteer-shift and availability block into a deterministic maximum-coverage, count-balanced roster with explicit open seats.

**Architecture:** A strict parser converts two text sections into bounded shift and volunteer records. A deterministic min-cost max-flow solver maximizes filled seats and then minimizes avoidable assignment-count imbalance; a separate exporter produces safe CSV. A semantic Vite browser shell owns only interaction, progress, rendering, recovery, and download behavior.

**Tech Stack:** Vanilla JavaScript modules, Vite, Vitest with happy-dom, TypeScript checkJS, Biome, Playwright E2E, and axe-core.

---

## File structure

- `index.html` — semantic task, status, and inline-result shell.
- `src/parser.js` — text grammar, validation, bounds, and normalized records.
- `src/scheduler.js` — eligibility graph, min-cost max-flow, and roster result.
- `src/export.js` — RFC 4180 CSV, formula neutralization, and safe filename.
- `src/main.js` — form state, friendly errors, rendering, shortcut, and download.
- `src/styles.css` — responsive automatic light/dark appearance.
- `tests/parser.test.js` — input contract and primary failures.
- `tests/scheduler.test.js` — coverage, fairness, determinism, and capacity.
- `tests/export.test.js` — safe stable CSV behavior.
- `tests/app.test.js` — DOM workflow and recovery.
- `playwright/roster-fit.spec.js` — real workflow, download, accessibility, responsive proof.
- `scripts/release-audit.mjs` — repository-local release invariants.
- `docs/roster-fit/` — data contract, interaction decision, validation receipt, and completion evidence.
- `docs/product/` — architecture and monetization hypothesis.
- `docs/handoffs/` — exact continuation state.

### Task 1: Scaffold the independent local-first repository

**Files:**

- Create: `package.json`
- Create: `vite.config.js`
- Create: `vitest.config.js`
- Create: `playwright.config.js`
- Create: `jsconfig.json`
- Create: `biome.json`
- Create: `.gitignore`
- Create: `index.html`

- [ ] **Step 1: Create package scripts and fixed development dependencies**

```json
{
  "name": "roster-fit",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "license": "MIT",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "vite build",
    "preview": "vite preview --host 127.0.0.1 --port 4187",
    "format": "biome format --write .",
    "format:check": "biome format .",
    "lint": "biome lint .",
    "typecheck": "tsc --noEmit --allowJs --checkJs",
    "test": "vitest run",
    "test:component": "node -e \"console.log('Component tests are not applicable: Roster Fit is vanilla JavaScript, not React.')\"",
    "test:e2e": "playwright test",
    "audit:release": "node scripts/release-audit.mjs",
    "validate": "npm run format:check && npm run lint && npm run typecheck && npm test && npm run build && npm run audit:release"
  },
  "devDependencies": {
    "@axe-core/playwright": "4.10.2",
    "@biomejs/biome": "2.5.5",
    "@playwright/test": "1.62.0",
    "happy-dom": "18.0.1",
    "typescript": "5.9.2",
    "vite": "7.3.6",
    "vitest": "3.2.7"
  }
}
```

- [ ] **Step 2: Install and prove the empty harness**

Run: `npm install`

Expected: exit `0`, a committed `package-lock.json`, and no credential prompt.

Run: `npm run build`

Expected: exit `0` and `dist/index.html`.

- [ ] **Step 3: Initialize the repository on main**

Run: `git init -b main`

Expected: `git branch --show-current` prints `main`.

- [ ] **Step 4: Commit the harness**

```bash
git add package.json package-lock.json vite.config.js vitest.config.js playwright.config.js jsconfig.json biome.json .gitignore index.html
git commit -m "chore: scaffold roster fit"
```

### Task 2: Define and implement the roster text parser

**Files:**

- Create: `tests/parser.test.js`
- Create: `src/parser.js`

- [ ] **Step 1: Write the failing happy-path and failure tests**

```js
import { describe, expect, it } from "vitest";
import { parseRosterText } from "../src/parser.js";

const sample = `Shifts
Food pantry AM | 2026-08-03 09:00-11:00 | 2
Food pantry PM | 2026-08-03 11:00-13:00 | 1

Volunteers
Aisha | 2026-08-03 09:00-13:00 | 2
Marco | 2026-08-03 09:00-11:00 | 1`;

describe("parseRosterText", () => {
  it("parses shifts and volunteers in source order", () => {
    const value = parseRosterText(sample);
    expect(value.shifts.map((shift) => shift.name)).toEqual([
      "Food pantry AM",
      "Food pantry PM",
    ]);
    expect(value.volunteers[0].limit).toBe(2);
    expect(value.volunteers[0].windows).toHaveLength(1);
  });

  it.each([
    ["", "empty"],
    ["Shifts\nA | 2026-08-03 10:00-09:00 | 1\n\nVolunteers\nB | 2026-08-03 09:00-10:00 | 1", "time"],
    ["Shifts\nA | 2026-08-03 09:00-10:00 | 0\n\nVolunteers\nB | 2026-08-03 09:00-10:00 | 1", "capacity"],
  ])("rejects invalid input as %s", (text, kind) => {
    expect(() => parseRosterText(text)).toThrow(
      expect.objectContaining({ kind }),
    );
  });
});
```

- [ ] **Step 2: Run the parser test and verify the intended failure**

Run: `npx vitest run tests/parser.test.js`

Expected: FAIL because `src/parser.js` does not exist.

- [ ] **Step 3: Implement the strict bounded parser**

```js
export class RosterInputError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "RosterInputError";
    this.kind = kind;
  }
}

const MAX_TEXT_BYTES = 256 * 1024;
const MAX_SHIFTS = 100;
const MAX_VOLUNTEERS = 500;
const MAX_SEATS = 50;

function parseWindow(value, kind = "time") {
  const match = value
    .trim()
    .match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})-(\d{2}:\d{2})$/);
  if (!match) throw new RosterInputError(kind, "Use YYYY-MM-DD HH:MM-HH:MM.");
  const start = new Date(`${match[1]}T${match[2]}:00`);
  const end = new Date(`${match[1]}T${match[3]}:00`);
  if (
    Number.isNaN(start.valueOf()) ||
    Number.isNaN(end.valueOf()) ||
    start >= end
  ) {
    throw new RosterInputError(kind, "Each time window needs a real start before its end.");
  }
  return { start: start.valueOf(), end: end.valueOf(), label: value.trim() };
}

function rows(section) {
  return section
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function positiveInteger(value, kind, maximum) {
  if (!/^\d+$/.test(value.trim())) throw new RosterInputError(kind, "Use a positive whole number.");
  const number = Number(value);
  if (number < 1 || number > maximum) throw new RosterInputError(kind, "The value is outside the supported limit.");
  return number;
}

function ensureUnique(records, kind) {
  const seen = new Set();
  for (const record of records) {
    const key = record.name.toLocaleLowerCase();
    if (seen.has(key)) throw new RosterInputError(kind, "Each name must be unique.");
    seen.add(key);
  }
}

export function parseRosterText(source) {
  if (!source.trim()) throw new RosterInputError("empty", "Paste shifts and volunteers first.");
  if (new TextEncoder().encode(source).byteLength > MAX_TEXT_BYTES) {
    throw new RosterInputError("size", "This roster is too large for one safe local run.");
  }
  const match = source.match(/^\s*Shifts\s*\r?\n([\s\S]*?)\r?\n\s*Volunteers\s*\r?\n([\s\S]+?)\s*$/i);
  if (!match) throw new RosterInputError("sections", "Keep one Shifts section above one Volunteers section.");
  const shifts = rows(match[1]).map((line, index) => {
    const fields = line.split("|").map((field) => field.trim());
    if (fields.length !== 3 || !fields[0]) throw new RosterInputError("shift-row", "Each shift needs name, time, and seats.");
    return { id: `shift-${index + 1}`, name: fields[0], ...parseWindow(fields[1]), capacity: positiveInteger(fields[2], "capacity", MAX_SEATS), order: index };
  });
  const volunteers = rows(match[2]).map((line, index) => {
    const fields = line.split("|").map((field) => field.trim());
    if (fields.length < 2 || fields.length > 3 || !fields[0]) throw new RosterInputError("volunteer-row", "Each volunteer needs a name and availability.");
    const windows = fields[1].split(";").map((window) => parseWindow(window));
    return { id: `volunteer-${index + 1}`, name: fields[0], windows, limit: fields[2] ? positiveInteger(fields[2], "limit", MAX_SHIFTS) : 1, order: index };
  });
  if (!shifts.length || !volunteers.length) throw new RosterInputError("sections", "Add at least one shift and one volunteer.");
  if (shifts.length > MAX_SHIFTS || volunteers.length > MAX_VOLUNTEERS) throw new RosterInputError("records", "This roster has more rows than one safe local run supports.");
  ensureUnique(shifts, "duplicate-shift");
  ensureUnique(volunteers, "duplicate-volunteer");
  return { shifts, volunteers };
}
```

- [ ] **Step 4: Run and pass parser tests**

Run: `npx vitest run tests/parser.test.js`

Expected: PASS.

- [ ] **Step 5: Commit parser behavior**

```bash
git add src/parser.js tests/parser.test.js
git commit -m "feat: parse roster text safely"
```

### Task 3: Implement maximum coverage with count-balanced assignments

**Files:**

- Create: `tests/scheduler.test.js`
- Create: `src/scheduler.js`

- [ ] **Step 1: Write a greedy-counterexample test**

```js
import { describe, expect, it } from "vitest";
import { buildFairRoster } from "../src/scheduler.js";

describe("buildFairRoster", () => {
  it("fills both seats when a naive first-match choice would leave one open", () => {
    const shifts = [
      { id: "s1", name: "Early", start: 0, end: 10, capacity: 1, order: 0 },
      { id: "s2", name: "Late", start: 10, end: 20, capacity: 1, order: 1 },
    ];
    const volunteers = [
      { id: "v1", name: "Flexible", windows: [{ start: 0, end: 20 }], limit: 1, order: 0 },
      { id: "v2", name: "Early only", windows: [{ start: 0, end: 10 }], limit: 1, order: 1 },
    ];
    const result = buildFairRoster({ shifts, volunteers });
    expect(result.filledSeats).toBe(2);
    expect(result.assignments.get("s1")).toEqual(["v2"]);
    expect(result.assignments.get("s2")).toEqual(["v1"]);
  });

  it("balances assignment counts after maximizing coverage", () => {
    const shifts = Array.from({ length: 4 }, (_, order) => ({
      id: `s${order}`,
      name: `Shift ${order}`,
      start: order * 10,
      end: order * 10 + 10,
      capacity: 1,
      order,
    }));
    const volunteers = ["A", "B"].map((name, order) => ({
      id: `v${order}`,
      name,
      windows: [{ start: 0, end: 40 }],
      limit: 4,
      order,
    }));
    const result = buildFairRoster({ shifts, volunteers });
    expect([...result.assignmentCounts.values()].sort()).toEqual([2, 2]);
  });
});
```

- [ ] **Step 2: Verify the focused failure**

Run: `npx vitest run tests/scheduler.test.js`

Expected: FAIL because `buildFairRoster` is absent.

- [ ] **Step 3: Implement a deterministic min-cost max-flow solver**

```js
function eligible(volunteer, shift) {
  return volunteer.windows.some(
    (window) => window.start <= shift.start && window.end >= shift.end,
  );
}

function addEdge(graph, from, to, capacity, cost) {
  const forward = { to, capacity, cost, reverse: graph[to].length, flow: 0 };
  const reverse = { to: from, capacity: 0, cost: -cost, reverse: graph[from].length, flow: 0 };
  graph[from].push(forward);
  graph[to].push(reverse);
}

function augment(graph, source, sink) {
  const distance = Array(graph.length).fill(Number.POSITIVE_INFINITY);
  const parent = Array(graph.length).fill(null);
  distance[source] = 0;
  for (let pass = 0; pass < graph.length - 1; pass += 1) {
    let changed = false;
    for (let from = 0; from < graph.length; from += 1) {
      if (!Number.isFinite(distance[from])) continue;
      graph[from].forEach((edge, edgeIndex) => {
        if (edge.flow >= edge.capacity) return;
        const next = distance[from] + edge.cost;
        if (next < distance[edge.to]) {
          distance[edge.to] = next;
          parent[edge.to] = { from, edgeIndex };
          changed = true;
        }
      });
    }
    if (!changed) break;
  }
  if (!parent[sink]) return false;
  for (let node = sink; node !== source; ) {
    const step = parent[node];
    const edge = graph[step.from][step.edgeIndex];
    edge.flow += 1;
    graph[node][edge.reverse].flow -= 1;
    node = step.from;
  }
  return true;
}

export function buildFairRoster({ shifts, volunteers }) {
  const source = 0;
  const slotStart = 1;
  const slots = volunteers.flatMap((volunteer) =>
    Array.from({ length: volunteer.limit }, (_, index) => ({ volunteer, index })),
  );
  const shiftStart = slotStart + slots.length;
  const sink = shiftStart + shifts.length;
  const graph = Array.from({ length: sink + 1 }, () => []);
  slots.forEach((slot, slotIndex) => {
    const node = slotStart + slotIndex;
    addEdge(graph, source, node, 1, slot.index * 1000 + slot.volunteer.order);
    shifts.forEach((shift, shiftIndex) => {
      if (eligible(slot.volunteer, shift)) {
        addEdge(graph, node, shiftStart + shiftIndex, 1, shift.order);
      }
    });
  });
  shifts.forEach((shift, index) => addEdge(graph, shiftStart + index, sink, shift.capacity, 0));
  while (augment(graph, source, sink)) {}
  const assignments = new Map(shifts.map((shift) => [shift.id, []]));
  const assignmentCounts = new Map(volunteers.map((volunteer) => [volunteer.id, 0]));
  slots.forEach((slot, slotIndex) => {
    for (const edge of graph[slotStart + slotIndex]) {
      const shiftIndex = edge.to - shiftStart;
      if (shiftIndex >= 0 && shiftIndex < shifts.length && edge.flow === 1) {
        assignments.get(shifts[shiftIndex].id).push(slot.volunteer.id);
        assignmentCounts.set(slot.volunteer.id, assignmentCounts.get(slot.volunteer.id) + 1);
      }
    }
  });
  for (const ids of assignments.values()) {
    ids.sort((left, right) => volunteers.find((v) => v.id === left).order - volunteers.find((v) => v.id === right).order);
  }
  const filledSeats = [...assignments.values()].reduce((sum, ids) => sum + ids.length, 0);
  return {
    assignments,
    assignmentCounts,
    filledSeats,
    totalSeats: shifts.reduce((sum, shift) => sum + shift.capacity, 0),
  };
}
```

- [ ] **Step 4: Prove coverage, fairness, capacity, limits, and determinism**

Run: `npx vitest run tests/scheduler.test.js`

Expected: PASS with the greedy counterexample filled and the balanced fixture split `2/2`.

- [ ] **Step 5: Commit the solver**

```bash
git add src/scheduler.js tests/scheduler.test.js
git commit -m "feat: build maximum coverage rosters"
```

### Task 4: Implement safe CSV export

**Files:**

- Create: `tests/export.test.js`
- Create: `src/export.js`

- [ ] **Step 1: Write the failing escaping and formula-neutralization test**

```js
import { expect, it } from "vitest";
import { rosterToCsv } from "../src/export.js";

it("escapes fields and neutralizes spreadsheet formulas", () => {
  const csv = rosterToCsv({
    shifts: [{ id: "s1", name: "=SUM(A1)", label: "2026-08-03 09:00-10:00", capacity: 2 }],
    volunteers: [{ id: "v1", name: "Aisha, Jr." }],
    result: { assignments: new Map([["s1", ["v1"]]]) },
  });
  expect(csv).toContain("\"'=SUM(A1)\"");
  expect(csv).toContain("\"Aisha, Jr.\"");
  expect(csv).toContain("OPEN SEAT");
});
```

- [ ] **Step 2: Verify the test fails**

Run: `npx vitest run tests/export.test.js`

Expected: FAIL because `rosterToCsv` is absent.

- [ ] **Step 3: Implement deterministic CSV**

```js
function neutralize(value) {
  const text = String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function cell(value) {
  return `"${neutralize(value).replaceAll('"', '""')}"`;
}

export function rosterToCsv({ shifts, volunteers, result }) {
  const names = new Map(volunteers.map((volunteer) => [volunteer.id, volunteer.name]));
  const rows = [["shift", "time", "seat", "volunteer", "review_status"]];
  for (const shift of shifts) {
    const assigned = result.assignments.get(shift.id) ?? [];
    for (let seat = 0; seat < shift.capacity; seat += 1) {
      rows.push([
        shift.name,
        shift.label,
        seat + 1,
        assigned[seat] ? names.get(assigned[seat]) : "OPEN SEAT",
        "COORDINATOR REVIEW REQUIRED",
      ]);
    }
  }
  return `${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function rosterFilename() {
  return "roster-fit-proposed-roster.csv";
}
```

- [ ] **Step 4: Pass export tests and commit**

Run: `npx vitest run tests/export.test.js`

Expected: PASS.

```bash
git add src/export.js tests/export.test.js
git commit -m "feat: export proposed rosters safely"
```

### Task 5: Build the minimum-interaction browser workflow

**Files:**

- Modify: `index.html`
- Create: `src/main.js`
- Create: `src/styles.css`
- Create: `tests/app.test.js`

- [ ] **Step 1: Write the failing DOM workflow test**

```js
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  document.body.innerHTML = `
    <form id="roster-form">
      <textarea id="roster-source"></textarea>
      <button type="submit">Build fair roster</button>
    </form>
    <p id="status"></p>
    <section id="result" hidden></section>
  `;
});
afterEach(() => vi.restoreAllMocks());

it("renders a result on the same page after one submit", async () => {
  await import("../src/main.js");
  document.querySelector("#roster-source").value = `Shifts
AM | 2026-08-03 09:00-10:00 | 1

Volunteers
Aisha | 2026-08-03 09:00-10:00 | 1`;
  document.querySelector("#roster-form").requestSubmit();
  expect(document.querySelector("#result").hidden).toBe(false);
  expect(document.querySelector("#result").textContent).toContain("Aisha");
});
```

- [ ] **Step 2: Verify the DOM test fails**

Run: `npx vitest run tests/app.test.js`

Expected: FAIL because the app does not render a roster.

- [ ] **Step 3: Build semantic form and inline-result shell**

```html
<main>
  <header>
    <p class="eyebrow">Volunteer scheduling, locally</p>
    <h1>Fit every willing hand into the work that needs doing.</h1>
    <p>Paste shifts and availability. Roster Fit fills the most seats it can, balances assignment counts, and shows every open seat.</p>
  </header>
  <form id="roster-form" novalidate>
    <label for="roster-source">Shifts and volunteers</label>
    <textarea id="roster-source" spellcheck="false" autofocus></textarea>
    <button type="submit">Build fair roster</button>
  </form>
  <p id="status" role="status" aria-live="polite"></p>
  <section id="result" aria-labelledby="result-title" hidden>
    <h2 id="result-title">Proposed roster</h2>
    <div id="summary"></div>
    <div id="shifts"></div>
    <button id="download" type="button" class="quiet">Download CSV</button>
  </section>
</main>
<script type="module" src="/src/main.js"></script>
```

- [ ] **Step 4: Wire submit, keyboard shortcut, safe rendering, and download**

```js
import { rosterToCsv, rosterFilename } from "./export.js";
import { parseRosterText, RosterInputError } from "./parser.js";
import { buildFairRoster } from "./scheduler.js";
import "./styles.css";

const form = document.querySelector("#roster-form");
const source = document.querySelector("#roster-source");
const status = document.querySelector("#status");
const resultView = document.querySelector("#result");
const summary = document.querySelector("#summary");
const shiftsView = document.querySelector("#shifts");
const download = document.querySelector("#download");
let current = null;

function friendly(error) {
  const messages = {
    empty: "Paste shifts and volunteers, then try again.",
    sections: "Keep one Shifts section above one Volunteers section.",
    time: "Check each date and make sure its start comes before its end.",
    size: "Use a smaller roster for this local run.",
    records: "Use fewer shifts or volunteers for this local run.",
  };
  return messages[error.kind] ?? "Check the roster text and try again.";
}

function render(data, roster) {
  shiftsView.replaceChildren();
  const names = new Map(data.volunteers.map((volunteer) => [volunteer.id, volunteer.name]));
  summary.textContent = `${roster.filledSeats} of ${roster.totalSeats} seats filled. Coordinator review required.`;
  data.shifts.forEach((shift) => {
    const card = document.createElement("article");
    const heading = document.createElement("h3");
    heading.textContent = shift.name;
    const assigned = roster.assignments.get(shift.id) ?? [];
    const list = document.createElement("ul");
    for (let seat = 0; seat < shift.capacity; seat += 1) {
      const item = document.createElement("li");
      item.textContent = assigned[seat] ? names.get(assigned[seat]) : "Open seat";
      list.append(item);
    }
    card.append(heading, list);
    shiftsView.append(card);
  });
  resultView.hidden = false;
}

function run() {
  try {
    status.textContent = "Building the fairest maximum-coverage roster…";
    const data = parseRosterText(source.value);
    const roster = buildFairRoster(data);
    current = { ...data, result: roster };
    render(data, roster);
    status.textContent = "Roster ready for coordinator review.";
  } catch (error) {
    current = null;
    resultView.hidden = true;
    status.textContent = friendly(error instanceof RosterInputError ? error : { kind: "internal" });
    source.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run();
});
source.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    form.requestSubmit();
  }
});
download.addEventListener("click", () => {
  if (!current) return;
  const url = URL.createObjectURL(new Blob([rosterToCsv(current)], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = rosterFilename();
  anchor.click();
  URL.revokeObjectURL(url);
});
```

- [ ] **Step 5: Pass DOM tests and commit**

Run: `npx vitest run tests/app.test.js`

Expected: PASS with inline result and preserved input.

```bash
git add index.html src/main.js src/styles.css tests/app.test.js
git commit -m "feat: add inline roster workflow"
```

### Task 6: Prove accessibility, responsive behavior, and download readback

**Files:**

- Create: `playwright/roster-fit.spec.js`
- Modify: `playwright.config.js`

- [ ] **Step 1: Write the real workflow test**

```js
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("builds and downloads a proposed roster without a result-opening action", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/");
  await page.locator("#roster-source").fill(`Shifts
AM | 2026-08-03 09:00-10:00 | 2

Volunteers
Aisha | 2026-08-03 09:00-10:00 | 1`);
  await page.getByRole("button", { name: "Build fair roster" }).click();
  await expect(page.getByRole("heading", { name: "Proposed roster" })).toBeVisible();
  await expect(page.getByText("Open seat")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(await file.suggestedFilename()).toBe("roster-fit-proposed-roster.csv");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(requests.filter((url) => !url.startsWith("http://127.0.0.1:4187"))).toEqual([]);
});
```

- [ ] **Step 2: Configure six screenshot projects**

Use phone `390×844`, tablet `820×1180`, and desktop `1440×1000`, each in light and dark `colorScheme`. Set `webServer.command` to `npm run build && npm run preview`, `url` to `http://127.0.0.1:4187`, and `reuseExistingServer` to `false`.

- [ ] **Step 3: Run Playwright and inspect failures**

Run: `npm run test:e2e`

Expected: PASS for valid workflow, keyboard shortcut, malformed recovery, CSV download, axe, console, network, responsive, and automatic appearance assertions.

- [ ] **Step 4: Commit E2E proof**

```bash
git add playwright playwright.config.js
git commit -m "test: prove roster workflow in browsers"
```

### Task 7: Complete documentation and release audit

**Files:**

- Create: `README.md`
- Create: `LICENSE`
- Create: `SECURITY.md`
- Create: `CONTRIBUTING.md`
- Create: `CHANGELOG.md`
- Create: `docs/roster-fit/data-contract.md`
- Create: `docs/roster-fit/minimum-interaction.md`
- Create: `docs/roster-fit/completion.md`
- Create: `docs/product/architecture.md`
- Create: `docs/product/monetization-hypothesis.md`
- Create: `docs/handoffs/2026-07-27-roster-fit.mdc`
- Create: `scripts/release-audit.mjs`

- [ ] **Step 1: Document exact behavior and boundaries**

State that the app maximizes filled seats before count balance, that “fair” is not merit or identity judgment, that every roster requires coordinator review, that source remains in browser memory, and that hosted, production, provider, payment, buyer, usage, revenue, and demand proof are absent.

- [ ] **Step 2: Implement release invariants**

```js
import { access, readFile } from "node:fs/promises";

const required = [
  "README.md",
  "LICENSE",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/roster-fit/completion.md",
  "docs/product/architecture.md",
  "docs/handoffs/2026-07-27-roster-fit.mdc",
];
await Promise.all(required.map((file) => access(file)));
const packageJson = JSON.parse(await readFile("package.json", "utf8"));
if (packageJson.license !== "MIT") throw new Error("MIT license metadata is required");
for (const script of ["build", "format:check", "lint", "typecheck", "test", "test:e2e"]) {
  if (!packageJson.scripts[script]) throw new Error(`Missing script: ${script}`);
}
```

- [ ] **Step 3: Run the complete local matrix**

Run: `npm run format && npm run validate && npm run test:e2e && npm audit --audit-level=high && npm pack --dry-run`

Expected: every command exits `0`; no critical workflow is skipped.

- [ ] **Step 4: Commit documentation and audit**

```bash
git add README.md LICENSE SECURITY.md CONTRIBUTING.md CHANGELOG.md docs scripts
git commit -m "docs: complete roster fit release evidence"
```

### Task 8: Capture and inspect visual proof

**Files:**

- Create: `proof/browser/*.png`
- Create: `proof/browser/inspection.md`

- [ ] **Step 1: Capture the successful result at six viewport/appearance combinations**

Run: `npm run test:e2e`

Expected: six named screenshots under `proof/browser`.

- [ ] **Step 2: Open every screenshot**

Inspect phone, tablet, and desktop in light and dark. Record hierarchy, clipping, contrast, focus, input readability, action dominance, result visibility, open-seat visibility, and recovery acceptance in `proof/browser/inspection.md`.

- [ ] **Step 3: Re-run after any visual fix**

Run: `npm run validate && npm run test:e2e`

Expected: PASS and every replacement screenshot re-inspected.

- [ ] **Step 4: Commit proof**

```bash
git add proof playwright src
git commit -m "test: record responsive visual proof"
```

### Task 9: Create the validation receipt and coherent release commit

**Files:**

- Create: `docs/roster-fit/validation-receipt.json`
- Modify: `docs/roster-fit/completion.md`

- [ ] **Step 1: Record only directly passed gates**

The receipt must identify environment, local-only scope, synthetic fixture classification, exact commands, unit/E2E/accessibility/responsive status, screenshot inspection path, dependency/secret/license/package checks, warning triage, and zero warning suppression.

- [ ] **Step 2: Re-run from the intended source state**

Run: `npm ci && npm run validate && npm run test:e2e && npm audit --audit-level=high && npm pack --dry-run`

Expected: exit `0` throughout.

- [ ] **Step 3: Commit the final validated state**

```bash
git add .
git commit -m "release: validate roster fit 1.0.0"
git status --short
```

Expected: clean output from `git status --short`.

### Task 10: Publish, register, and close the lane

**Files:**

- Create: central completed-app registry record for claim `20260727T174634-0700-lane17-roster-fit`
- Modify: Lane 17 state and next-step queue through the state helper
- Modify: automation memory, live TOML next steps, parent completion docs, and handoffs

- [ ] **Step 1: Publish only through the scoped helper**

Run the exact `codex-ai-project-github-publish.py` invocation accepted by its `--help`, with app path `/Users/fortunevieyra/Documents/Github/ai-projects/factory-apps/lane-17/roster-fit`, repository `roster-fit`, public visibility, default branch `main`, and the validation receipt.

Expected: new public `ownasquare/roster-fit`; local HEAD equals remote `main`.

- [ ] **Step 2: Independently read GitHub metadata and main SHA**

Expected: public visibility, default branch `main`, Pages disabled, and API commit SHA exactly equal to local HEAD.

- [ ] **Step 3: Record GitHub and the immutable completed-app record**

The completed record must contain fingerprint, qualification, minimum-interaction path, exact validation, branch, local SHA, remote SHA, API readback, proof labels, no blockers, and next release decision.

- [ ] **Step 4: Empty the tested queue and call complete-app**

Expected: Lane 17 helper returns `status=complete`, `stage=closeout`, `github_push_verified=true`, and zero remaining next steps.

- [ ] **Step 5: Run post-learning and governance closeout**

Run self-learning post-run for `1000-apps-lane-17-nonprofit-community-grants`; update memory with runtime; refresh live TOML and handoffs; validate configured mirrors.

- [ ] **Step 6: Stop when the objective is complete**

Do not deploy hosted infrastructure, enable GitHub Pages, contact users, connect providers or payments, or infer demand from public pain evidence.
