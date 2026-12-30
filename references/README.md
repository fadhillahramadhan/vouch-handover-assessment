# Vouch handover design notes

Use [the gallery](index.html) for visual direction and [schema.sql](schema.sql) for the proposed MySQL definitions. The seven previews are static illustrations. The example counts, manager identity and images are illustrative. Use the actual input and verified sources to produce a report.

The design follows the [assessment brief](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/BRIEF.md). The sample content comes from the [event history](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/data/events.json) and the [relief staff log](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/data/night-logs.md). Keep the public handover flow independent of authentication and storage.

## Reading the report

Use a white workspace with an actionable list. Put the morning selector beside the title and group items by priority. Selecting a row opens its source history beside the list on desktop or in a separate view on mobile. The illustration belongs on sign-in. Never present generated hotel imagery as evidence of an event. Print and search are optional design ideas. Implement the date picker, safe source inspection, loading, errors and retry first.

## Database boundaries

The design has eight domain tables and one technical session table. Import the SQL once into a selected, empty test database. It creates tables and connection settings only. Use a disposable instance, InnoDB, a 3072-byte index key limit for long UTF-8 keys, a strict SQL mode and UTC connections. Schema changes commit implicitly.

| Table | Responsibility | How to read it |
| --- | --- | --- |
| `hotel` | Property identity and local timezone | Match the external hotel ID to `hotel_code`. Do not infer a tenant from a room. |
| `hotel_user` | Manager login | Resolve the hotel, then check a numeric user ID or normalized email, active flag and Argon2id password hash. |
| `hotel_session` | Authenticated session | The session adapter must map the columns explicitly. Match a session ID digest, check expiry and the active user, and remove expired or revoked sessions. |
| `event` | A structured description or verbatim prose excerpt | Preserve the original source ID or a stable prose reference. Quote the SQL table name with backticks. |
| `issue` | A single operational problem | Match subject, category, location and stay reference where available. A room may have several open issues. |
| `issue_log` | One observation per issue and source revision | Use the evidence time and shift for ordering. A disputed resolution can reopen the thread. |
| `handover` | One saved snapshot | Record the author from the session, local morning, timezone, cutoff instant and warning array. |
| `handover_detail` | Ordered report item | Map description, priority and morning-relative state to the public item fields. |
| `handover_detail_reference` | Evidence behind a saved item | Resolve the original event through a matching issue log. Both foreign keys include the hotel and issue. |

```mermaid
erDiagram
  hotel ||--o{ hotel_user : employs
  hotel_user ||--o{ hotel_session : opens
  hotel_user ||--o{ handover : saves
  hotel ||--o{ event : records
  hotel ||--o{ issue : tracks
  issue ||--o{ issue_log : collects
  event ||--o{ issue_log : supports
  issue ||--o{ handover_detail : describes
  handover ||--o{ handover_detail : contains
  handover_detail ||--|{ handover_detail_reference : cites
  issue_log ||--o{ handover_detail_reference : verifies
```

## Rules for the application

- Read only the authenticated hotel on every saved-data query. Composite foreign keys check the integrity of writes. They cannot authorize reads. Anonymous demo requests process only their submitted data.
- Normalize emails by trimming and lowercasing. Generate lowercase UUIDs before insert. Validate source IDs, preserve case and reject leading or trailing whitespace. Keep numeric database IDs separate from JSON references.
- Store UTC instants with milliseconds. For the morning of 30 May 2026 in Singapore, the inclusive cutoff is 29 May 2026 at 23:00 UTC. A note from the night of 27 May without a time keeps a local shift date of 27 May and a null timestamp. Flag uncertainty. Never invent a clock time.
- Preserve source text and revisions. Reuse an identical observation on repeat import. Flag changed content for the same source ID. Append an accepted correction as a new revision. Reference a single version of a source per report and keep older snapshots tied to their original evidence. Use insert-only privileges for historical data where feasible.
- Validate the warning array, active flags, non-empty evidence and every claimed fact in the service. Each item must have at least one reference before commit. A foreign key alone cannot enforce this minimum. Return a warning for an empty feed. Never save a failed generation as a complete report.
- Use one transaction for the snapshot, its details and references. On any error explicitly roll back the same connection before returning it to the pool. Read a saved report by hotel and UUID, order by `detail_position`, and follow its references to the exact evidence rows.

## Example to trace

For room 312, link the initial no-show decision in `evt_0010`, the relief staff's later charge and the dispute in `evt_0012`. The latest note leaves the cancellation unverified. Keep all three sources available to the manager. Avoid exposing a guest name in the preview.

## Checks performed

The reference SQL passed 22 checks on a temporary MySQL Community Server 5.7.40 instance with TCP disabled and a separate data directory. The import produced nine InnoDB tables and eleven foreign keys. The checks covered tenant boundaries, duplicate keys, UTF-8 text, revisions, snapshot retrieval, invalid references and rollback on disconnect. See [the recorded results](schema-checks.txt).

These checks covered the schema only. Re-run them against the deployment version. Authentication, the session adapter, application rollback, API responses, browser interactions and deployment still require implementation and testing. Record preparation separately from the timed build.
