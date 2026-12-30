# Build decisions

The candidate and Codex reviewed the brief, prepared `AGENTS.md`, sketched the UI and drafted and tested a MySQL schema before the build.

- **Build started** on 30 December 2026 at 11:34:45 WIB (UTC+07:00).
- **Build finished** on 30 December 2026 at 12:11:25 WIB (UTC+07:00).

## Scope and architecture

The public handover runs from one request. Express validates the input, the handover service reconciles events, and React uses the same endpoint as a curl client. MySQL is used for manager accounts, sessions and saved reports. The dashboard supports date selection, original source inspection, loading, errors and retry.

The API and frontend have separate folders with one npm package. Controllers handle HTTP details, services own business decisions, and models own persistence. Both input formats produce the same observation type. The browser uses the shared priority and state values and displays the server's decisions. This keeps the current implementation small and leaves room to add other extractors or input formats.

The prototype leaves live property-management integrations, automated charge or room updates, and model-assisted extraction for a later iteration.

## Reconciliation and grounding

The service converts the selected date to 07:00 in the hotel's timezone. It includes events exactly at the cutoff and excludes later events. Structured events use the original event ID and timestamp. A prose observation keeps the original line, uses a source ID derived from that text and its shift date, and uses a dated section or explicit timestamp to locate it in the timeline.

Matching starts with issue category and room or location. Stay-sensitive categories take known change of guest into account. When a note could match more than one thread, the service keeps it separate and asks for review. The observation history determines whether a thread is new, still open, newly resolved or resolved earlier. A scheduled repair and a disputed charge can both leave a thread open. The report groups actionable items first.

Each item includes references to its supporting descriptions or prose excerpts. Headings and review suggestions use fixed wording, with specific quantities drawn from the text. Conflicting event IDs are excluded with a warning. Unconfirmed dates, ambiguous matches and proposed charges are surfaced for review. Instructions embedded in notes appear as evidence for inspection. React renders source text as text nodes. The runtime generates reports with deterministic parsing and reconciliation.

## What Codex helped verify

Codex helped implement the normalization and reconciliation, then verified the claim that scheduling a vendor does not resolve the room 112 repair. The API test `reconciles the corridor leak and keeps the scheduled aircon repair open` checks that claim against the supplied events for 29 and 30 May. The same test verifies that the corridor leak moves from newly resolved to resolved earlier. A separate fixture test verifies that the uncertain room 205 note links back to the original stay after the correction in commit `c508669`.

The initial Actions workflow referenced the mapped MySQL service port at job level. The run failed before tests. Commit `e001573` moved the lookup into the integration-test step, where the runner has the mapped port.

## Verification and remaining work

| Check | Local result after the refactor |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` | Passed |
| `npm test` | 12 passed |
| `npm run test:mysql` | 7 passed on isolated MySQL 5.7.40 |
| `npm run test:browser` | 3 passed in Chromium |
| Local browser and API smoke check | Passed with the supplied hotel and morning |
| Local account smoke check | Two named managers signed in and signed out successfully |

GitHub Actions verified commit `c508669` on Linux with MySQL 8.4 and Chromium. It also smoke-tested the Docker image and uploaded the resulting image archive. The SSH deployment job requires a configured Docker host. The verified preview currently runs locally. [Verification run](https://github.com/fadhillahramadhan/vouch-handover-assessment/actions/runs/52684387018)

### Sign-in follow-up after the build

The original form asked managers for a hotel code and accepted an email address or numeric ID. The demo serves one hotel, so the revised form asks only for email and password. The server defaults to the hotel in the feed and scopes the email lookup to that hotel. The session still carries the internal user ID for report ownership.

The local rerun passed type checks, lint, the build, 12 unit and API checks including architecture tests, 8 MySQL tests and 4 Chromium tests. The new tests cover numeric ID rejection and correcting a failed sign-in. Both local accounts also passed a browser check for sign-in, session persistence after refresh and sign-out.

### Manager workflow after the build

The brief requires unresolved issues to carry over. The read-only archive and separate manager actions are product choices added during local review. Only the latest completed morning with fresh evidence accepts manager updates. An issue left untouched on 29 May appears on 30 May without a manual transfer. A later note can update its evidence while a manager continues work. Once resolved, the issue remains accessible through history. A single original snapshot per hotel and shift preserves the report separately from the action log.

The manager board uses the same filtered issue set for cards and status counts. The server checks the last action ID inside a transaction to reject a conflicting update. A hotel-level lock keeps this simple for a small demo and serializes writes within a hotel. The feed is read at startup. A live shift ingestion service is outside this prototype.

The local follow-up passed type checks, lint, build, 13 unit and API checks, 16 tests on an isolated MySQL 5.7.40 instance, and 7 Chromium tests. A separate two-manager browser run verified the switch from 29 to 30 May, retained progress, read-only past reports, resolution history and reopening. These results cover the local revision. The earlier CI run covers its original commit.

### Lessons and next steps

One surprise was that reopening a disputed no-show required evidence from both the structured export and a Chinese staff note. The report lets the manager see the original decision, the recorded charge and the later dispute in the same history.

In hours 3–6 I would extend the fixture matrix with more prose layouts, languages and room turnover cases, then measure when issues are incorrectly joined or split. The current parser recognizes dated sections, timestamped lines and explicit cues. Older notes without usable dates and unfamiliar phrases require review. I'd add a reviewed sample set for those fallback cases, check browser behaviour with overlapping requests, and run end-to-end smoke checks against a durable deployment.
