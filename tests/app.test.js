import { beforeEach, describe, expect, it, vi } from "vitest";
import { friendlyMessage, mountApp } from "../src/main.js";
import { RosterInputError } from "../src/parser.js";

const validText = `Shifts
Food pantry AM | 2026-08-03 09:00-11:00 | 2

Volunteers
Aisha | 2026-08-03 09:00-11:00 | 1`;

function fixture() {
  document.body.innerHTML = `
    <form id="roster-form"><textarea id="roster-source"></textarea><button type="submit">Build fair roster</button></form>
    <p id="status"></p><p id="error" hidden></p>
    <section id="result" hidden><div id="summary"></div><div id="shifts"></div><button id="download" type="button">Download CSV</button></section>
  `;
  Element.prototype.scrollIntoView = vi.fn();
  mountApp(document);
}

function sourceElement() {
  return /** @type {HTMLTextAreaElement} */ (document.querySelector("#roster-source"));
}

function formElement() {
  return /** @type {HTMLFormElement} */ (document.querySelector("#roster-form"));
}

function resultElement() {
  return /** @type {HTMLElement} */ (document.querySelector("#result"));
}

/**
 * @param {string} selector
 * @returns {HTMLElement}
 */
function element(selector) {
  return /** @type {HTMLElement} */ (document.querySelector(selector));
}

describe("Roster Fit browser workflow", () => {
  beforeEach(fixture);

  it("renders a proposed roster in place after one submit", async () => {
    const source = sourceElement();
    source.value = validText;
    formElement().requestSubmit();
    await Promise.resolve();
    expect(resultElement().hidden).toBe(false);
    expect(source.selectionStart).toBe(0);
    expect(source.scrollTop).toBe(0);
    expect(element("#shifts").textContent).toContain("Aisha");
    expect(element("#shifts").textContent).toContain("Open seat");
  });

  it("supports the direct keyboard submit path", async () => {
    const source = sourceElement();
    source.value = validText;
    source.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
    );
    await Promise.resolve();
    expect(resultElement().hidden).toBe(false);
  });

  it("keeps source text and gives one friendly recovery sentence", async () => {
    const source = sourceElement();
    source.value = "not a roster";
    formElement().requestSubmit();
    await Promise.resolve();
    expect(source.value).toBe("not a roster");
    expect(resultElement().hidden).toBe(true);
    expect(element("#error").textContent).toBe(
      "Keep one Shifts section above one Volunteers section.",
    );
  });
});

it("does not expose technical parser text", () => {
  expect(friendlyMessage(new RosterInputError("time", "stack-shaped detail"))).toBe(
    "Check each date and make sure its start comes before its end.",
  );
});
