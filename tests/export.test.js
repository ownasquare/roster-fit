import { describe, expect, it } from "vitest";
import { rosterFilename, rosterToCsv } from "../src/export.js";

const header = '"shift","time","seat","volunteer","review_status"\r\n';

describe("rosterToCsv", () => {
  it("writes one row per seat in deterministic source order", () => {
    const csv = rosterToCsv({
      shifts: [
        {
          id: "shift-later",
          name: "Community supper",
          label: "2026-08-03 17:00-19:00",
          capacity: 2,
          order: 1,
        },
        {
          id: "shift-first",
          name: "Morning pantry",
          label: "2026-08-03 09:00-11:00",
          capacity: 2,
          order: 0,
        },
      ],
      volunteers: [
        { id: "volunteer-later", name: "Zoë", order: 1 },
        { id: "volunteer-first", name: "Áine", order: 0 },
      ],
      result: {
        assignments: new Map([
          ["shift-later", []],
          ["shift-first", ["volunteer-later", "volunteer-first"]],
        ]),
      },
    });

    expect(csv).toBe(
      `${header}` +
        '"Morning pantry","2026-08-03 09:00-11:00","1","Áine","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"Morning pantry","2026-08-03 09:00-11:00","2","Zoë","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"Community supper","2026-08-03 17:00-19:00","1","OPEN SEAT","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"Community supper","2026-08-03 17:00-19:00","2","OPEN SEAT","COORDINATOR REVIEW REQUIRED"\r\n',
    );
  });

  it("uses RFC 4180 escaping and neutralizes spreadsheet formulas", () => {
    const csv = rosterToCsv({
      shifts: [
        {
          id: "shift-1",
          name: '=SUM(A1,"quoted")',
          label: "+2026-08-03 09:00-10:00",
          capacity: 4,
          order: 0,
        },
      ],
      volunteers: [
        { id: "volunteer-1", name: "Aisha, Jr.", order: 0 },
        { id: "volunteer-2", name: "-Marco", order: 1 },
        { id: "volunteer-3", name: "@Renée", order: 2 },
        { id: "volunteer-4", name: " =HYPERLINK()", order: 3 },
      ],
      result: {
        assignments: new Map([
          ["shift-1", ["volunteer-1", "volunteer-2", "volunteer-3", "volunteer-4"]],
        ]),
      },
    });

    expect(csv).toBe(
      `${header}` +
        '"\'=SUM(A1,""quoted"")","\'+2026-08-03 09:00-10:00","1","Aisha, Jr.","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"\'=SUM(A1,""quoted"")","\'+2026-08-03 09:00-10:00","2","\'-Marco","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"\'=SUM(A1,""quoted"")","\'+2026-08-03 09:00-10:00","3","\'@Renée","COORDINATOR REVIEW REQUIRED"\r\n' +
        '"\'=SUM(A1,""quoted"")","\'+2026-08-03 09:00-10:00","4","\' =HYPERLINK()","COORDINATOR REVIEW REQUIRED"\r\n',
    );
  });

  it("renders every seat as open when coverage is zero", () => {
    const csv = rosterToCsv({
      shifts: [
        {
          id: "shift-1",
          name: "Cleanup",
          label: "2026-08-04 14:00-15:00",
          capacity: 3,
          order: 0,
        },
      ],
      volunteers: [],
      result: { assignments: new Map() },
    });

    expect(csv.match(/"OPEN SEAT"/g)).toHaveLength(3);
    expect(csv.match(/"COORDINATOR REVIEW REQUIRED"/g)).toHaveLength(3);
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});

it("uses a fixed safe filename", () => {
  expect(rosterFilename()).toBe("roster-fit-proposed-roster.csv");
});
