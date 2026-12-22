# AI usage log

## 2026-12-21 · Codex · Prompt 0

- Delegated review of Round 2 rules, extraction of the contract, project planning and documentation.
- The owner supplied the screenshot, portal text, scoring panel and expanded FAQ. Codex checked the public timeline and rules, GitHub visibility and creation time, existing history and available files.
- The public link redirected to a landing page. Its sample challenge differs from Twiggy. The rules list an earlier deadline than the portal. The follow-up FAQ resolved the bonus cap and clarified the single exception for inaccessible links.
- A local script matched the problem section to the paste, checked eight tool names, both paths, 51 distinct requirement IDs and local documentation links. Git confirmed .env and .env.local are ignored.
- The official files are missing. No schema was inferred or application code written. No application tests, live checks, submission or owner attestation took place.

## Next entry

Date and tools, delegated work, verification method and evidence, mistakes and corrections, independent owner work.

## 2026-12-21 · Codex · Prompt 0 data audit

The owner supplied the v1 ZIP. Codex inspected its contents, extracted the six files and ran local Python checks for ZIP integrity, byte equality, contiguous IDs, matching CSV and JSON fields, joins and counts by city. Codex reviewed the intent expectations and restaurant text as untrusted data.

The guide understates the spice range. Two requests reference unavailable entries and two dish pairs differ only by ID. The raw files remain unchanged. No app, database seed, agent eval or live test was run.

## 2026-12-21 · Codex · Deployment prerequisites

- The owner requested deployment and provided planning advice from Claude. The repository contained only planning documents and data. No v2 playbook or implementation was found.
- Codex implemented the migration, startup, health, token issuance, deployment probe, tests and container recipe. Checked a clean npm install, TypeScript build, two Vitest tests, HTTP responses and two production-mode launches on one local file. The restart retained 120 restaurants, 3,000 dishes, two users and two token digests.
- The original Vitest command included compiled duplicates. Restricted discovery with --dir tests. A clean install attempted a native rebuild, so verified the bundled SQLite binary with npm ci --ignore-scripts. The SDK probe failed at anonymous MCP initialization (404). Docker daemon unavailable.
- Gitleaks 8.30.1 scanned all four original commits with no findings. Repeat on each new commit. The connected Vercel account listed no Twiggy project or database integration. No live checks, Inspector session, agent evals or bonus work took place.

## 2026-12-21 · Codex · Revised Prompt 1

The owner supplied Claude’s revised playbook and approved defining missing REST paths and arguments. Codex wrote the commerce migration, authentication, search, checkout, documentation and tests. No manual owner acceptance or deployment is claimed.

Vitest passed in a temporary copy with a test profile whose allergen array TypeScript inferred too broadly. Explicit profile typing fixed the build. Review also caught that an early second acknowledgement could advance prompt state. It now fails without advancing, covered by a repeated early attempt. Offloaded macOS dependencies stalled workspace runs. A clean install restored the build and test suite.

Nine tests passed locally. Real curl requests against the local server returned D0618 at 27,200 paise and 27 minutes, placed an order, rejected reuse with PREVIEW and cancelled it. HTTP tests covered two users and login after restart. No agent evals or live checks ran.

## 2026-12-22 · Codex · Prompt 2 database prerequisite

The owner selected free Neon and Vercel Hobby and reserved Neon setup and secret entry. Codex pushed the two pending commits, checked both refs, migrated the REST services to pg, adapted nine tests to PGlite and added a reseed and competing checkout test.

An initial query conversion misplaced two closing brackets. TypeScript caught it. After correction, a clean npm ci in a temporary copy avoided offloaded workspace dependencies. The build and 10 tests passed. Codex ran the seed twice against temporary PostgreSQL 19, then used curl and Node fetch on the local server. Health was true. D0604 cost 27,200 paise with a 30-minute ETA. Concurrent submissions produced PLACED and PREVIEW. The other user had an empty cart and got HTTP 404 on tracking. No Neon, MCP, Inspector or live verification yet.
