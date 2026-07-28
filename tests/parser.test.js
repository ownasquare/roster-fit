import { describe, expect, it } from "vitest";
import { parseRosterText, RosterInputError } from "../src/parser.js";

const sample = `Shifts
Food pantry AM | 2026-08-03 09:00-11:00 | 2
Food pantry PM | 2026-08-03 11:00-13:00 | 1

Volunteers
Aisha | 2026-08-03 09:00-11:00; 2026-08-03 11:00-13:00 | 2
Marco | 2026-08-03 09:00-11:00`;

/**
 * @param {string} source
 * @param {string} kind
 */
function expectInputError(source, kind) {
  try {
    parseRosterText(source);
    throw new Error("Expected parseRosterText to reject the input.");
  } catch (error) {
    expect(error).toBeInstanceOf(RosterInputError);
    expect(error).toMatchObject({
      name: "RosterInputError",
      kind,
    });
  }
}

describe("parseRosterText", () => {
  it("parses shifts and volunteers in stable source order", () => {
    const value = parseRosterText(sample);

    expect(value.shifts).toHaveLength(2);
    expect(value.shifts.map((shift) => shift.name)).toEqual(["Food pantry AM", "Food pantry PM"]);
    expect(value.shifts[0]).toMatchObject({
      id: "shift-1",
      capacity: 2,
      label: "2026-08-03 09:00-11:00",
      order: 0,
    });
    expect(value.shifts[0].start).toBeLessThan(value.shifts[0].end);

    expect(value.volunteers.map((volunteer) => volunteer.name)).toEqual(["Aisha", "Marco"]);
    expect(value.volunteers[0]).toMatchObject({
      id: "volunteer-1",
      limit: 2,
      order: 0,
    });
    expect(value.volunteers[0].windows).toHaveLength(2);
    expect(value.volunteers[1].limit).toBe(1);
  });

  it("accepts CRLF input and the inclusive numeric bounds", () => {
    const source = `Shifts
Large shift | 2026-08-03 09:00-10:00 | 50

Volunteers
Casey | 2026-08-03 09:00-10:00 | 100`.replaceAll("\n", "\r\n");

    const value = parseRosterText(source);

    expect(value.shifts[0].capacity).toBe(50);
    expect(value.volunteers[0].limit).toBe(100);
  });

  it.each([
    ["", "empty"],
    [" \r\n\t ", "empty"],
    [
      "Volunteers\nB | 2026-08-03 09:00-10:00\n\nShifts\nA | 2026-08-03 09:00-10:00 | 1",
      "sections",
    ],
    ["Shifts\n\nVolunteers\nB | 2026-08-03 09:00-10:00", "sections"],
    ["Shifts\nA | 2026-08-03 09:00-10:00\n\nVolunteers\nB | 2026-08-03 09:00-10:00", "shift-row"],
    ["Shifts\nA | 2026-08-03 09:00-10:00 | 1\n\nVolunteers\nB", "volunteer-row"],
    ["Shifts\nA | 2026-08-03 10:00-09:00 | 1\n\nVolunteers\nB | 2026-08-03 09:00-10:00", "time"],
    ["Shifts\nA | 2026-02-30 09:00-10:00 | 1\n\nVolunteers\nB | 2026-08-03 09:00-10:00", "time"],
    [
      "Shifts\nA | 2026-08-03 09:00-10:00 | 0\n\nVolunteers\nB | 2026-08-03 09:00-10:00",
      "capacity",
    ],
    [
      "Shifts\nA | 2026-08-03 09:00-10:00 | 51\n\nVolunteers\nB | 2026-08-03 09:00-10:00",
      "capacity",
    ],
    [
      "Shifts\nA | 2026-08-03 09:00-10:00 | 1\n\nVolunteers\nB | 2026-08-03 09:00-10:00 | 0",
      "limit",
    ],
    [
      "Shifts\nA | 2026-08-03 09:00-10:00 | 1\n\nVolunteers\nB | 2026-08-03 09:00-10:00 | 101",
      "limit",
    ],
  ])("uses the stable %s error kind", (source, kind) => {
    expectInputError(source, kind);
  });

  it("rejects an empty availability segment as a time error", () => {
    const source = `Shifts
A | 2026-08-03 09:00-10:00 | 1

Volunteers
B | 2026-08-03 09:00-10:00; | 1`;

    expectInputError(source, "time");
  });

  it("detects duplicate shift and volunteer names case-insensitively", () => {
    const duplicateShift = `Shifts
Food pantry | 2026-08-03 09:00-10:00 | 1
food PANTRY | 2026-08-03 10:00-11:00 | 1

Volunteers
Aisha | 2026-08-03 09:00-11:00`;
    const duplicateVolunteer = `Shifts
Food pantry | 2026-08-03 09:00-10:00 | 1

Volunteers
Aisha | 2026-08-03 09:00-10:00
AISHA | 2026-08-03 09:00-10:00`;

    expectInputError(duplicateShift, "duplicate-shift");
    expectInputError(duplicateVolunteer, "duplicate-volunteer");
  });

  it("enforces the UTF-8 source-size bound before section parsing", () => {
    expectInputError("é".repeat(128 * 1024 + 1), "size");
  });

  it("enforces the shift and volunteer record bounds", () => {
    const shiftRows = Array.from(
      { length: 101 },
      (_, index) => `Shift ${index + 1} | 2026-08-03 09:00-10:00 | 1`,
    ).join("\n");
    const volunteerRows = Array.from(
      { length: 501 },
      (_, index) => `Volunteer ${index + 1} | 2026-08-03 09:00-10:00`,
    ).join("\n");

    expectInputError(
      `Shifts\n${shiftRows}\n\nVolunteers\nAisha | 2026-08-03 09:00-10:00`,
      "records",
    );
    expectInputError(
      `Shifts\nA | 2026-08-03 09:00-10:00 | 1\n\nVolunteers\n${volunteerRows}`,
      "records",
    );
  });

  it("limits total seats to keep local matching responsive", () => {
    const supportedShiftRows = Array.from(
      { length: 10 },
      (_, index) => `Shift ${index + 1} | 2026-08-03 09:00-10:00 | 50`,
    ).join("\n");
    const oversizedShiftRows = `${supportedShiftRows}
Shift 11 | 2026-08-03 09:00-10:00 | 1`;
    const volunteerRow = "Aisha | 2026-08-03 09:00-10:00";

    expect(
      parseRosterText(`Shifts\n${supportedShiftRows}\n\nVolunteers\n${volunteerRow}`).shifts,
    ).toHaveLength(10);
    expectInputError(`Shifts\n${oversizedShiftRows}\n\nVolunteers\n${volunteerRow}`, "records");
  });
});
