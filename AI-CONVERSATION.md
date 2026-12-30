# AI collaboration on the night-shift handover

Selected exchanges with Codex, translated from Indonesian and paraphrased for clarity. Related messages are grouped together.

## Planning the database tests

**Fadhillah**

Let's start with `AGENTS.md`. Include SOLID, KISS and YAGNI in the design guidelines. Use MySQL and make sure we test it.

**Codex**

I'll add integration tests against a real MySQL instance to the checklist. I'll keep the sign-in tests separate so reviewers can try `POST /handover` without an account.

## Reviewing the controller code

**Fadhillah**

Why are some controllers calling models directly? I'd like the API and the React app to be easy to change. Keep the controllers simple and avoid duplicating logic.

**Codex**

I'll move the sign-in and saved-report logic into services. The controllers will call those services, and the models will handle queries and transactions. In React, each feature will have its own service for API requests.

## What changed after the review

The [refactor](https://github.com/fadhillahramadhan/vouch-handover-assessment/commit/d046543e78fcff5bf9052e9de8df09c762841639) separated the API and frontend. The [architecture tests](tests/architecture.test.ts) check for direct model or database imports in routes and controllers, and for network calls outside frontend services. The [MySQL tests](tests/mysql.test.ts) check that a failed detail insert rolls back the whole report.
