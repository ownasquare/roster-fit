# Roster Fit data contract

## Source envelope

Roster Fit accepts one UTF-8 text value up to 256 KiB. It must contain one
`Shifts` section followed by one `Volunteers` section.

Blank lines are ignored. Names are compared case-insensitively for duplicate
detection but preserved for display.

## Shift row

```text
Name | YYYY-MM-DD HH:MM-HH:MM | required seats
```

- Name: non-empty and unique among shifts.
- Date and time: one local calendar date with a real start before its end.
- Seats: positive whole number from 1 through 50.
- The app supports at most 100 shifts in one run.
- The combined capacity across all shifts is limited to 500 seats so matching
  remains responsive in the browser.

## Volunteer row

```text
Name | availability window[; another window] | maximum assignments
```

- Name: non-empty and unique among volunteers.
- Availability: one or more local date/time windows in the shift format.
- Maximum assignments: optional positive whole number; defaults to 1.
- The app supports at most 500 volunteers in one run.

## Eligibility

A volunteer is eligible for a shift only when at least one stated
availability window starts no later than the shift and ends no earlier than
the shift.

The app does not infer travel time, breaks, role qualifications, preferences,
access needs, credentials, or conflicts between different shifts. The
coordinator remains responsible for reviewing those realities.

## Output

The inline result contains:

- filled seats divided by total seats;
- explicit open-seat count;
- volunteer count;
- assigned volunteer names grouped by shift; and
- one visible `Open seat` entry for every unfilled seat.

The optional CSV contains one row per seat with a constant
`COORDINATOR REVIEW REQUIRED` status. Cells beginning with spreadsheet formula
characters are neutralized before download.
