/**
 * @typedef {"empty" | "size" | "sections" | "shift-row" | "time" | "capacity" | "volunteer-row" | "limit" | "records" | "duplicate-shift" | "duplicate-volunteer"} RosterInputErrorKind
 *
 * @typedef {{
 *   start: number;
 *   end: number;
 *   label: string;
 * }} AvailabilityWindow
 *
 * @typedef {{
 *   id: string;
 *   name: string;
 *   start: number;
 *   end: number;
 *   label: string;
 *   capacity: number;
 *   order: number;
 * }} Shift
 *
 * @typedef {{
 *   id: string;
 *   name: string;
 *   windows: AvailabilityWindow[];
 *   limit: number;
 *   order: number;
 * }} Volunteer
 *
 * @typedef {{
 *   shifts: Shift[];
 *   volunteers: Volunteer[];
 * }} ParsedRoster
 */

export class RosterInputError extends Error {
  /**
   * @param {RosterInputErrorKind} kind
   * @param {string} message
   */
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
const MAX_TOTAL_SEATS = 500;

/**
 * @param {number} year
 * @returns {boolean}
 */
function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * @param {number} year
 * @param {number} month
 * @returns {number}
 */
function daysInMonth(year, month) {
  const monthLengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return monthLengths[month - 1] ?? 0;
}

/**
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @param {number} hour
 * @param {number} minute
 * @returns {number}
 */
function utcTimestamp(year, month, day, hour, minute) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, 0, 0);
  return date.valueOf();
}

/**
 * @param {string} value
 * @returns {AvailabilityWindow}
 */
function parseWindow(value) {
  const label = value.trim();
  const match = label.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
  if (!match) {
    throw new RosterInputError("time", "Use YYYY-MM-DD HH:MM-HH:MM.");
  }

  const [, yearText, monthText, dayText, startHourText, startMinuteText] = match;
  const endHourText = match[6];
  const endMinuteText = match[7];
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const startHour = Number(startHourText);
  const startMinute = Number(startMinuteText);
  const endHour = Number(endHourText);
  const endMinute = Number(endMinuteText);

  const validDate =
    year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
  const validStartClock =
    startHour >= 0 && startHour <= 23 && startMinute >= 0 && startMinute <= 59;
  const validEndClock = endHour >= 0 && endHour <= 23 && endMinute >= 0 && endMinute <= 59;
  if (!validDate || !validStartClock || !validEndClock) {
    throw new RosterInputError(
      "time",
      "Each time window needs a real calendar date and clock time.",
    );
  }

  const start = utcTimestamp(year, month, day, startHour, startMinute);
  const end = utcTimestamp(year, month, day, endHour, endMinute);
  if (start >= end) {
    throw new RosterInputError("time", "Each time window needs a real start before its end.");
  }

  return { start, end, label };
}

/**
 * @param {string} section
 * @returns {string[]}
 */
function rows(section) {
  return section
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * @param {string} value
 * @param {"capacity" | "limit"} kind
 * @param {number} maximum
 * @returns {number}
 */
function positiveInteger(value, kind, maximum) {
  if (!/^\d+$/.test(value.trim())) {
    throw new RosterInputError(kind, "Use a positive whole number.");
  }

  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
    throw new RosterInputError(kind, "The value is outside the supported limit.");
  }
  return number;
}

/**
 * @param {{ name: string }[]} records
 * @param {"duplicate-shift" | "duplicate-volunteer"} kind
 */
function ensureUnique(records, kind) {
  const seen = new Set();
  for (const record of records) {
    const key = record.name.toLowerCase();
    if (seen.has(key)) {
      throw new RosterInputError(kind, "Each name must be unique.");
    }
    seen.add(key);
  }
}

/**
 * Parse the complete local roster input contract.
 *
 * @param {string} source
 * @returns {ParsedRoster}
 * @throws {RosterInputError}
 */
export function parseRosterText(source) {
  if (!source.trim()) {
    throw new RosterInputError("empty", "Paste shifts and volunteers first.");
  }
  if (new TextEncoder().encode(source).byteLength > MAX_TEXT_BYTES) {
    throw new RosterInputError("size", "This roster is too large for one safe local run.");
  }

  const match = source.match(
    /^\s*Shifts[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*Volunteers[ \t]*\r?\n([\s\S]*?)\s*$/i,
  );
  if (!match) {
    throw new RosterInputError("sections", "Keep one Shifts section above one Volunteers section.");
  }

  const shiftRows = rows(match[1]);
  const volunteerRows = rows(match[2]);
  if (!shiftRows.length || !volunteerRows.length) {
    throw new RosterInputError("sections", "Add at least one shift and one volunteer.");
  }
  if (shiftRows.length > MAX_SHIFTS || volunteerRows.length > MAX_VOLUNTEERS) {
    throw new RosterInputError(
      "records",
      "This roster has more rows than one safe local run supports.",
    );
  }

  const shifts = shiftRows.map((line, index) => {
    const fields = line.split("|").map((field) => field.trim());
    if (fields.length !== 3 || !fields[0]) {
      throw new RosterInputError("shift-row", "Each shift needs name, time, and seats.");
    }

    return {
      id: `shift-${index + 1}`,
      name: fields[0],
      ...parseWindow(fields[1]),
      capacity: positiveInteger(fields[2], "capacity", MAX_SEATS),
      order: index,
    };
  });
  const totalSeats = shifts.reduce((sum, shift) => sum + shift.capacity, 0);
  if (totalSeats > MAX_TOTAL_SEATS) {
    throw new RosterInputError(
      "records",
      "This roster has more seats than one safe local run supports.",
    );
  }

  const volunteers = volunteerRows.map((line, index) => {
    const fields = line.split("|").map((field) => field.trim());
    if (fields.length < 2 || fields.length > 3 || !fields[0]) {
      throw new RosterInputError("volunteer-row", "Each volunteer needs a name and availability.");
    }

    const windows = fields[1].split(";").map(parseWindow);
    const limit = fields.length === 2 ? 1 : positiveInteger(fields[2], "limit", MAX_SHIFTS);
    return {
      id: `volunteer-${index + 1}`,
      name: fields[0],
      windows,
      limit,
      order: index,
    };
  });

  ensureUnique(shifts, "duplicate-shift");
  ensureUnique(volunteers, "duplicate-volunteer");
  return { shifts, volunteers };
}
