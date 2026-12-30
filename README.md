# Vouch night-shift handover

The morning manager can select a date, see what needs attention first, and read the original evidence behind each item. The demo uses the supplied JSON events and staff notes. The same API accepts other hotels and date ranges.

## Run locally

Use Node.js 24. The version used in CI is pinned in [.node-version](.node-version).

~~~sh
npm ci
npm run build
npm start
~~~

Open [the local dashboard](http://localhost:3000/) and compare 29 and 30 May 2026. The corridor leak moves from newly resolved to resolved earlier. The air-conditioning repair stays open when the vendor visit is scheduled. Select a report item to inspect its source history.

## Call the API

Send `hotel`, `events`, `proseText` and a hotel-local `morningDate` to `POST /handover`. The response includes `items`, `sources` and `warnings`. The included fixture files contain the request data for this example.

~~~sh
node -e "const fs = require('node:fs'); const { hotel, events } = JSON.parse(fs.readFileSync('data/events.json', 'utf8')); process.stdout.write(JSON.stringify({ hotel, events, proseText: fs.readFileSync('data/night-logs.md', 'utf8'), morningDate: process.argv[1] }))" 2026-05-30 \
  | curl --fail-with-body -sS -H "Content-Type: application/json" --data-binary @- http://localhost:3000/handover
~~~

In PowerShell 7, use `curl.exe` and `'@-'`. Run the same pipeline on one line without the shell line continuation.

## Enable manager sign-in and saved reports

The public dashboard and `POST /handover` work without credentials. The manager sign-in and saved reports use MySQL.

1. Create an empty MySQL database and set `MYSQL_URL` and a random `SESSION_SECRET` of at least 32 characters in a local `.env`. See [.env.example](.env.example).
2. Run `npm run db:migrate`. It applies both files in [the migrations folder](api/src/database/migrations).
3. Set `MANAGER_EMAIL`, `MANAGER_NAME` and `MANAGER_PASSWORD` for each account you create. Use at least 12 characters for the password. Run `npm run db:seed` once per account.
4. Start the server with `node --env-file-if-exists=.env dist/api/src/server.js`. Choose **Manager sign in** and enter hotel code `lumen-sg`, your user ID or email, and your password.

Manager accounts are scoped to their hotel. The demo seed creates managers for Lumen Boutique Hotel. Saved reports retain the original evidence and can be reopened after sign-in.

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

For `npm run test:mysql`, set `MYSQL_TEST_URL` to an empty disposable database whose name ends in `_test`. The integration suite applies both migrations itself. CI provides an isolated MySQL service.

Run `node scripts/smoke.mjs http://localhost:3000` against a running app to verify the browser entry point and the sample handover response.

## Delivery

The GitHub workflow runs the checks, starts the built container for a smoke test, and packages the verified image on `main`. The optional SSH deployment requires a configured host with Docker and an HTTPS reverse proxy, plus deployment secrets and `PUBLIC_BASE_URL`. Set the repository variable `DEPLOY_ENABLED` to `true` once that host is ready. The public deployment URL is pending.

See the [assessment brief](BRIEF.md), [build decisions](DECISIONS.md) and [conversation excerpt](AI-CONVERSATION.md).
