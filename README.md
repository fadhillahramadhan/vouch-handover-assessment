# Vouch night-shift handover

The morning manager can select a date, see what needs attention first, and read the original evidence behind each item. The demo uses the supplied JSON events and staff notes. The same API accepts other hotels and date ranges.

## Demo and build window

- [Open the live demo](https://vouch.synarchdigital.com/)
- [Handover API](https://vouch.synarchdigital.com/handover) accepts `POST` with a JSON body. The example below calls the deployed endpoint.

The initial focused build ran on 30 December 2026 from 11:34:45 to 12:11:25 WIB (UTC+07:00), within the two-hour window. [Build decisions](DECISIONS.md) records preparation and the later local review and release work.

## Run locally

Use Node.js 24. The version used in CI is pinned in [.node-version](.node-version).

~~~sh
npm ci
npm run fixtures
npm run build
npm start
~~~

Open [the local dashboard](http://localhost:3000/) and compare 29 and 30 May 2026. The corridor leak moves from newly resolved to resolved earlier. The air-conditioning repair stays open when the vendor visit is scheduled. Select a report item to inspect its source history.

## Call the API

Send `hotel`, `events`, `proseText` and a hotel-local `morningDate` to `POST /handover`. The response includes `items`, `sources` and `warnings`. Run `npm run fixtures` to fetch the sample from Vouch's public assessment repository. The `data/` folder stays local.

~~~sh
node -e "const fs = require('node:fs'); const { hotel, events } = JSON.parse(fs.readFileSync('data/events.json', 'utf8')); process.stdout.write(JSON.stringify({ hotel, events, proseText: fs.readFileSync('data/night-logs.md', 'utf8'), morningDate: process.argv[1] }))" 2026-05-30 \
  | curl --fail-with-body -sS -H "Content-Type: application/json" --data-binary @- https://vouch.synarchdigital.com/handover
~~~

In PowerShell 7, use `curl.exe` and `'@-'`. Run the same pipeline on one line without the shell line continuation.

## Enable manager sign-in and saved reports

The public dashboard and `POST /handover` work without credentials. The manager sign-in and saved reports use MySQL.

1. Create an empty MySQL database and set `MYSQL_URL` and a random `SESSION_SECRET` of at least 32 characters in a local `.env`. See [.env.example](.env.example).
2. Run `npm run db:migrate`. It applies the three numbered files in [the migrations folder](api/src/database/migrations).
3. Set `MANAGER_EMAIL`, `MANAGER_NAME` and `MANAGER_PASSWORD` for each account you create. Use 12 to 512 characters for the password. Run `npm run db:seed` once per account.
4. Start the server with `node --env-file-if-exists=.env dist/api/src/server.js`. Choose **Sign in** and enter your email and password.

The browser signs in to Lumen Boutique Hotel by default. `POST /manager/login` accepts `email` and `password`. API clients can specify a different hotel with the optional `hotel` code. Each lookup is scoped to one hotel. Saved reports retain the original evidence and can be reopened after sign-in.

For a private local review, seed `reviewer@vouch.test` and set `HOST=127.0.0.1`, `NODE_ENV=development`, `ENABLE_REVIEWER_LOGIN=1` and `VOUCH_REVIEWER_PASSWORD` to the seeded password on the server. Anyone with access to that instance can sign in as the reviewer. Keep it off shared and public servers. The browser only receives the reviewer email. Choose **Use another account** for a regular sign-in.

## Manage the handover

The date picker opens the latest completed shift with its own log. The sample ends on 30 May 2026. Earlier mornings are read-only. The server also checks the selected morning before saving an action or a report.

Unfinished work carries forward automatically, including issues nobody has acknowledged. A new note about the same open issue preserves work in progress. A confirmed resolution removes it from later active lists. **Resolved history** shows earlier resolutions, including issues subsequently reopened. Resolving and reopening require a note.

Search by room, issue, source text, note or staff name. Each tab counts the matching cards with that exact status. Priority is a separate filter. **Save original report** keeps a single 07:00 snapshot for the selected hotel and morning. Manager actions save separately as they happen.

## Project structure

| Path | Responsibility |
| --- | --- |
| `api/src/routes` | URLs and route middleware |
| `api/src/controllers` | Request validation and HTTP responses |
| `api/src/services` | Evidence extraction, reconciliation, authentication and saved-report use cases |
| `api/src/models` and `api/src/database` | MySQL queries, connections and migrations |
| `api/src/config`, `api/src/middleware` and `api/src/utils` | Runtime settings, request and session helpers, and shared backend utilities |
| `frontend/src` | React pages, layout, feature components, hooks, and API clients |
| `shared/handover.ts` | Request and response types and the allowed priority and state values |
| `shared/actions.ts` | Manager status transitions and action types |
| `tests` | API, MySQL integration and browser tests |

Routes call controllers, controllers call services, and services use models when they need the database. For local development, run `npm run dev` for the API and `npm run ui:dev` for the Vite frontend in separate terminals.

## Checks

~~~sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
~~~

For `npm run test:mysql`, set `MYSQL_TEST_URL` to an empty disposable database whose name ends in `_test`. The integration suite applies the migrations itself. CI provides an isolated MySQL service.

Run `node scripts/smoke.mjs http://localhost:3000` against a running app to verify the browser entry point and the sample handover response.

## Delivery

The GitHub workflow runs the checks, starts the built container for a smoke test, and packages the verified image on `main`. The Synarch deployment uses that image behind Nginx with an isolated MySQL database. The optional automated SSH deployment uses the production environment. It requires deployment secrets, `PUBLIC_BASE_URL` and the repository variable `DEPLOY_ENABLED=true`.

See the [assessment brief](BRIEF.md), [design handoff](Vouch-design-handoff.md), [build decisions](DECISIONS.md) and [conversation excerpt](AI-CONVERSATION.md).
