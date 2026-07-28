import { describe, expect, it } from "vitest";
import { buildFairRoster } from "../src/scheduler.js";

/**
 * @param {string} id
 * @param {number} start
 * @param {number} end
 * @param {number} order
 * @param {number} [capacity]
 */
function shift(id, start, end, order, capacity = 1) {
  return {
    id,
    name: id,
    start,
    end,
    capacity,
    order,
  };
}

/**
 * @param {string} id
 * @param {{start: number, end: number}[]} windows
 * @param {number} order
 * @param {number} [limit]
 */
function volunteer(id, windows, order, limit = 1) {
  return {
    id,
    name: id,
    windows,
    limit,
    order,
  };
}

/**
 * @param {ReturnType<typeof buildFairRoster>} result
 */
function snapshot(result) {
  return {
    assignments: [...result.assignments],
    assignmentCounts: [...result.assignmentCounts],
    totalSeats: result.totalSeats,
    filledSeats: result.filledSeats,
    openSeats: result.openSeats,
    openSeatsByShift: [...result.openSeatsByShift],
  };
}

describe("buildFairRoster", () => {
  it("fills both seats when a naive first match would strand the late shift", () => {
    const shifts = [shift("early", 0, 10, 0), shift("late", 10, 20, 1)];
    const volunteers = [
      volunteer("flexible", [{ start: 0, end: 20 }], 0),
      volunteer("early-only", [{ start: 0, end: 10 }], 1),
    ];

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.filledSeats).toBe(2);
    expect(result.openSeats).toBe(0);
    expect(result.assignments.get("early")).toEqual(["early-only"]);
    expect(result.assignments.get("late")).toEqual(["flexible"]);
  });

  it("repairs a multi-step greedy chain to reach maximum coverage", () => {
    const shifts = [
      shift("first", 0, 10, 0),
      shift("second", 10, 20, 1),
      shift("third", 20, 30, 2),
    ];
    const volunteers = [
      volunteer("flexible", [{ start: 0, end: 30 }], 0),
      volunteer("first-only", [{ start: 0, end: 10 }], 1),
      volunteer("second-only", [{ start: 10, end: 20 }], 2),
    ];

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.filledSeats).toBe(3);
    expect(result.assignments.get("first")).toEqual(["first-only"]);
    expect(result.assignments.get("second")).toEqual(["second-only"]);
    expect(result.assignments.get("third")).toEqual(["flexible"]);
  });

  it("requires one availability window to contain the whole shift", () => {
    const shifts = [shift("whole", 10, 20, 0)];
    const volunteers = [
      volunteer("partial", [{ start: 0, end: 19 }], 0),
      volunteer(
        "adjacent-windows",
        [
          { start: 0, end: 15 },
          { start: 15, end: 30 },
        ],
        1,
      ),
      volunteer("exact", [{ start: 10, end: 20 }], 2),
    ];

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.assignments.get("whole")).toEqual(["exact"]);
    expect([...result.assignmentCounts]).toEqual([
      ["partial", 0],
      ["adjacent-windows", 0],
      ["exact", 1],
    ]);
  });

  it("honors capacities and volunteer limits with explicit seat totals", () => {
    const shifts = [shift("one", 0, 10, 0), shift("two", 10, 20, 1), shift("three", 20, 30, 2)];
    const fullWindow = [{ start: 0, end: 30 }];
    const volunteers = [
      volunteer("limited", fullWindow, 0, 1),
      volunteer("available", fullWindow, 1, 1),
    ];

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.totalSeats).toBe(3);
    expect(result.filledSeats).toBe(2);
    expect(result.openSeats).toBe(1);
    expect([...result.openSeatsByShift.values()].reduce((sum, open) => sum + open, 0)).toBe(1);
    expect(result.assignmentCounts.get("limited")).toBe(1);
    expect(result.assignmentCounts.get("available")).toBe(1);
    for (const assigned of result.assignments.values()) {
      expect(assigned.length).toBeLessThanOrEqual(1);
    }
  });

  it("never assigns one volunteer to two seats in the same shift", () => {
    const shifts = [shift("large", 0, 10, 0, 3)];
    const volunteers = [
      volunteer("a", [{ start: 0, end: 10 }], 0, 3),
      volunteer("b", [{ start: 0, end: 10 }], 1, 3),
    ];

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.assignments.get("large")).toEqual(["a", "b"]);
    expect(result.filledSeats).toBe(2);
    expect(result.openSeats).toBe(1);
    expect(new Set(result.assignments.get("large")).size).toBe(2);
  });

  it("minimizes avoidable assignment-count imbalance after coverage", () => {
    const shifts = Array.from({ length: 4 }, (_, order) =>
      shift(`shift-${order}`, order * 10, order * 10 + 10, order),
    );
    const volunteers = ["a", "b"].map((id, order) =>
      volunteer(id, [{ start: 0, end: 40 }], order, 4),
    );

    const result = buildFairRoster({ shifts, volunteers });

    expect(result.filledSeats).toBe(4);
    expect([...result.assignmentCounts.values()].sort()).toEqual([2, 2]);
  });

  it("uses source order only to break otherwise equal solutions", () => {
    const shifts = [shift("first", 0, 10, 0), shift("second", 10, 20, 1)];
    const volunteers = ["a", "b", "c"].map((id, order) =>
      volunteer(id, [{ start: 0, end: 20 }], order, 2),
    );
    const expected = snapshot(buildFairRoster({ shifts, volunteers }));

    expect(expected.assignments).toEqual([
      ["first", ["a"]],
      ["second", ["b"]],
    ]);
    expect(expected.assignmentCounts).toEqual([
      ["a", 1],
      ["b", 1],
      ["c", 0],
    ]);

    for (let run = 0; run < 20; run += 1) {
      expect(snapshot(buildFairRoster({ shifts, volunteers }))).toEqual(expected);
    }
  });

  it("returns stable empty results when no volunteer is temporally eligible", () => {
    const shifts = [shift("night", 20, 30, 0, 2)];
    const volunteers = [volunteer("day", [{ start: 0, end: 10 }], 0, 2)];

    const result = buildFairRoster({ shifts, volunteers });

    expect(snapshot(result)).toEqual({
      assignments: [["night", []]],
      assignmentCounts: [["day", 0]],
      totalSeats: 2,
      filledSeats: 0,
      openSeats: 2,
      openSeatsByShift: [["night", 2]],
    });
  });
});
