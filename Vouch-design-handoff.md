# Vouch design handoff

The design prioritizes the morning manager's first decision. The report groups urgent work, pending work and information under clear headings. Every item opens its original source notes and keeps the report usable on desktop and mobile.

## Review the demo

1. Open the [live dashboard](https://vouch.synarchdigital.com/). The sample defaults to 30 May 2026.
2. Open **Previous morning** to read the 29 May handover. The corridor leak is resolved on 29 May. The disputed no-show and other unfinished work continue into 30 May with their original sources.
3. Sign in with a provisioned manager account to use the status filters and follow-up controls. Past mornings are read-only. Use **Resolved history** to inspect closed work or reopen an issue from the current handover.
4. Search using a room number, the issue text, a source note or a staff name. The status badges and counts describe the same matching cases.
5. Use **Save original report** to retain the 07:00 handover and its original evidence. Manager follow-ups save separately.

## Implementation

- The morning picker selects a completed shift with source records. The date is interpreted in the hotel's timezone.
- Source notes are shown next to the list on desktop. On mobile, selecting an issue opens its details in a full-height panel. HTML in the notes displays as literal text.
- The public report remains available without a manager session. MySQL stores manager sessions, status changes and saved reports by hotel. See the [database migrations](api/src/database/migrations).
- The front desk feed is the authoritative source for the original report. The app flags uncertain claims and shows the evidence behind them.

The initial build ran from 11:34:45 to 12:11:25 WIB on 30 December 2026. [Build decisions](DECISIONS.md) records the timed build, verification and later revisions.
