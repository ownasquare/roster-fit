const FORMULA_PREFIX = /^\s*[=+\-@]/u;
const OPEN_SEAT = "OPEN SEAT";
const REVIEW_STATUS = "COORDINATOR REVIEW REQUIRED";
const SAFE_FILENAME = "roster-fit-proposed-roster.csv";

/**
 * @typedef {object} CsvShift
 * @property {string} id
 * @property {string} name
 * @property {string} label
 * @property {number} capacity
 * @property {number} [order]
 */

/**
 * @typedef {object} CsvVolunteer
 * @property {string} id
 * @property {string} name
 * @property {number} [order]
 */

/**
 * @typedef {object} CsvRosterResult
 * @property {Map<string, string[]>} assignments
 */

/**
 * @param {unknown} value
 */
function neutralize(value) {
  const text = String(value);
  return FORMULA_PREFIX.test(text) ? `'${text}` : text;
}

/**
 * @param {unknown} value
 */
function cell(value) {
  return `"${neutralize(value).replaceAll('"', '""')}"`;
}

/**
 * @template {{ order?: number }} T
 * @param {readonly T[]} records
 * @returns {T[]}
 */
function inSourceOrder(records) {
  return records
    .map((record, index) => ({ index, record }))
    .sort((left, right) => {
      const leftOrder =
        typeof left.record.order === "number" && Number.isInteger(left.record.order)
          ? left.record.order
          : left.index;
      const rightOrder =
        typeof right.record.order === "number" && Number.isInteger(right.record.order)
          ? right.record.order
          : right.index;
      return leftOrder - rightOrder || left.index - right.index;
    })
    .map(({ record }) => record);
}

/**
 * @param {{
 *   shifts: CsvShift[],
 *   volunteers: CsvVolunteer[],
 *   result: CsvRosterResult,
 * }} input
 */
export function rosterToCsv({ shifts, volunteers, result }) {
  const orderedVolunteers = inSourceOrder(volunteers);
  const volunteerNames = new Map(
    orderedVolunteers.map((volunteer) => [volunteer.id, volunteer.name]),
  );
  const volunteerRanks = new Map(
    orderedVolunteers.map((volunteer, index) => [volunteer.id, index]),
  );
  /** @type {(string | number)[][]} */
  const rows = [["shift", "time", "seat", "volunteer", "review_status"]];

  for (const shift of inSourceOrder(shifts)) {
    const assigned = [...(result.assignments.get(shift.id) ?? [])]
      .map((volunteerId, index) => ({ index, volunteerId }))
      .sort((left, right) => {
        const leftRank = volunteerRanks.get(left.volunteerId) ?? Number.MAX_SAFE_INTEGER;
        const rightRank = volunteerRanks.get(right.volunteerId) ?? Number.MAX_SAFE_INTEGER;
        return leftRank - rightRank || left.index - right.index;
      })
      .map(({ volunteerId }) => volunteerId);

    for (let seat = 0; seat < shift.capacity; seat += 1) {
      const volunteerId = assigned[seat];
      rows.push([
        shift.name,
        shift.label,
        seat + 1,
        volunteerId === undefined ? OPEN_SEAT : (volunteerNames.get(volunteerId) ?? OPEN_SEAT),
        REVIEW_STATUS,
      ]);
    }
  }

  return `${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function rosterFilename() {
  return SAFE_FILENAME;
}
