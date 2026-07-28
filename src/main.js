import { rosterFilename, rosterToCsv } from "./export.js";
import { parseRosterText, RosterInputError } from "./parser.js";
import { buildFairRoster } from "./scheduler.js";
import "./styles.css";

const FRIENDLY_ERRORS = {
  empty: "Paste shifts and volunteers, then try again.",
  sections: "Keep one Shifts section above one Volunteers section.",
  "shift-row": "Check each shift row and use name, time, then seats.",
  "volunteer-row": "Check each volunteer row and use name, availability, then limit.",
  time: "Check each date and make sure its start comes before its end.",
  capacity: "Give every shift between 1 and 50 seats.",
  limit: "Give every volunteer a positive assignment limit.",
  "duplicate-shift": "Give each shift a different name, then try again.",
  "duplicate-volunteer": "Give each volunteer a different name, then try again.",
  size: "Use a smaller roster for this local run.",
  records: "Use fewer shifts or volunteers for this local run.",
};

/**
 * @param {unknown} error
 * @returns {string}
 */
export function friendlyMessage(error) {
  if (error instanceof RosterInputError && FRIENDLY_ERRORS[error.kind]) {
    return FRIENDLY_ERRORS[error.kind];
  }
  return "Check the roster text and try again.";
}

/**
 * @param {string | number} value
 * @param {string} label
 * @returns {HTMLDivElement}
 */
function makeMetric(value, label) {
  const metric = document.createElement("div");
  metric.className = "metric";
  const number = document.createElement("strong");
  number.textContent = String(value);
  const text = document.createElement("span");
  text.textContent = label;
  metric.append(number, text);
  return metric;
}

/**
 * @param {Document} root
 */
export function mountApp(root = document) {
  const form = /** @type {HTMLFormElement | null} */ (root.querySelector("#roster-form"));
  if (!(form instanceof HTMLFormElement) || form.dataset.mounted === "true") return;
  const source = /** @type {HTMLTextAreaElement | null} */ (root.querySelector("#roster-source"));
  const status = /** @type {HTMLElement | null} */ (root.querySelector("#status"));
  const errorView = /** @type {HTMLElement | null} */ (root.querySelector("#error"));
  const resultView = /** @type {HTMLElement | null} */ (root.querySelector("#result"));
  const summary = /** @type {HTMLElement | null} */ (root.querySelector("#summary"));
  const shiftsView = /** @type {HTMLElement | null} */ (root.querySelector("#shifts"));
  const download = /** @type {HTMLButtonElement | null} */ (root.querySelector("#download"));
  if (
    !(source instanceof HTMLTextAreaElement) ||
    !(status instanceof HTMLElement) ||
    !(errorView instanceof HTMLElement) ||
    !(resultView instanceof HTMLElement) ||
    !(summary instanceof HTMLElement) ||
    !(shiftsView instanceof HTMLElement) ||
    !(download instanceof HTMLButtonElement)
  ) {
    return;
  }

  form.dataset.mounted = "true";
  const sourceElement = source;
  const statusElement = status;
  const errorElement = errorView;
  const resultElement = resultView;
  const summaryElement = summary;
  const shiftsElement = shiftsView;
  const downloadElement = download;
  /** @type {(ReturnType<typeof parseRosterText> & {result: ReturnType<typeof buildFairRoster>}) | null} */
  let current = null;
  const hasCoarsePointer =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  if (document.activeElement === document.body && !hasCoarsePointer) {
    sourceElement.focus();
  }

  /**
   * @param {ReturnType<typeof parseRosterText>} data
   * @param {ReturnType<typeof buildFairRoster>} roster
   */
  function render(data, roster) {
    const names = new Map(data.volunteers.map((volunteer) => [volunteer.id, volunteer.name]));
    summaryElement.replaceChildren(
      makeMetric(`${roster.filledSeats}/${roster.totalSeats}`, "seats filled"),
      makeMetric(roster.totalSeats - roster.filledSeats, "open seats"),
      makeMetric(data.volunteers.length, "volunteers"),
    );
    shiftsElement.replaceChildren();
    for (const shift of data.shifts) {
      const card = document.createElement("article");
      card.className = "shift-card";
      const header = document.createElement("div");
      header.className = "shift-header";
      const title = document.createElement("h3");
      title.textContent = shift.name;
      const time = document.createElement("p");
      time.textContent = shift.label;
      header.append(title, time);
      const list = document.createElement("ol");
      list.className = "seat-list";
      const assigned = roster.assignments.get(shift.id) ?? [];
      for (let seat = 0; seat < shift.capacity; seat += 1) {
        const item = document.createElement("li");
        const badge = document.createElement("span");
        badge.className = assigned[seat] ? "seat-badge" : "seat-badge open";
        badge.textContent = String(seat + 1);
        const person = document.createElement("span");
        person.textContent = assigned[seat]
          ? (names.get(assigned[seat]) ?? "Unknown volunteer")
          : "Open seat";
        item.append(badge, person);
        list.append(item);
      }
      card.append(header, list);
      shiftsElement.append(card);
    }
    resultElement.hidden = false;
    resultElement.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function run() {
    errorElement.hidden = true;
    statusElement.textContent = "Building the best-covered, most balanced roster…";
    await Promise.resolve();
    try {
      const data = parseRosterText(sourceElement.value);
      const roster = buildFairRoster(data);
      current = { ...data, result: roster };
      sourceElement.setSelectionRange(0, 0);
      sourceElement.scrollTop = 0;
      render(data, roster);
      statusElement.textContent = "Roster ready for coordinator review.";
    } catch (error) {
      current = null;
      resultElement.hidden = true;
      statusElement.textContent = "";
      errorElement.textContent = friendlyMessage(error);
      errorElement.hidden = false;
      sourceElement.focus();
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void run();
  });

  sourceElement.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  downloadElement.addEventListener("click", () => {
    if (!current) return;
    const url = URL.createObjectURL(
      new Blob([rosterToCsv(current)], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = rosterFilename();
    anchor.click();
    URL.revokeObjectURL(url);
  });
}

if (typeof document !== "undefined") {
  mountApp(document);
}
