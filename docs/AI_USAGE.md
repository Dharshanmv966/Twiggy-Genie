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

## 2026-12-22 · Codex · MCP and first deployment

The owner created Neon, entered the connection string in the ignored .env, confirmed Vercel Hobby, enabled the repository integration and requested the ten-minute idle check. Codex wrote the SDK handlers, tools, tests, retry logic, deployment configuration, public API page, external check and documentation. The owner has not yet completed the walkthrough.

The Mac's DNS resolver refused the Neon host. A one-time DNS-over-HTTPS lookup let the seed connect with TLS hostname verification intact. No custom DNS resolver is in the app. The first TypeScript build of the tools found a widened status string. Preserving the literal states fixed it. The Vercel API initially rejected GitHub linking until the owner enabled access. The first build expected a public directory. Codex added an API landing page and checked the replacement deployment.

The clean local build and 14 Vitest tests passed. Tests included all eight injected descriptions, wrong-user, stale, expired and repeated confirmations, early acknowledgement, closed restaurants and transient read failures. Codex tested the SDK client and Inspector CLI 2.13.0 locally and on Vercel. Inspector listed tools and read a cart. Live signup and login shared a cart. Two unsafe additions and an over-budget quantity were refused with three alternatives each. A ₹2,058 preview required an extra acknowledgement, placement succeeded once, reuse failed and cancellation succeeded. The two-user SDK probe placed, tracked and cancelled a ₹272 simulated order. No official agent evals or hidden grader tests ran.

The first [external check](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51056127212) measured HTTP 200 in 2,485 ms after 600,101 ms idle on commit 4e9d678. It reported D0604, 27,200 paise, 30 minutes, cart counts 1 and 0, PLACED, a rejected foreign lookup and CANCELLED. A fresh public clone built and passed the 14 tests then present. Gitleaks 8.30.1 found no leaks in its 11 commits.

Reviewing Vercel logs exposed express-rate-limit proxy errors even though the HTTP probes passed. Codex restricted trust in the edge address to the Vercel entry point and added two tests. After 12 malformed login requests a second address receives its own allowance on Vercel, while a local client cannot escape its limit by setting a header. The updated build and all 16 tests passed.

## 2026-12-22 · Codex · Prompt 3

The owner supplied the Gemini credential in local and production environments and requested the free tiers. Codex checked Google pricing and rate-limit docs, listed the project's available models, verified a real function call and configured Gemini 3.5 Flash-Lite. No exact project quota was inferred. No second provider was needed for these smoke checks.

Codex built the React UI and original bowl illustration, SSE handler, Gemini plan parser, SDK client, transaction-safe edits, tracking and tests. The mock tests use an in-process PGlite database with real HTTP and MCP calls. A clean build revealed that the SDK structured response needed a narrower TypeScript type. Local real-model conversations validated checkout, edits, questions, refusal, injected text, high-value approval and tracking. Codex inspected the desktop UI and a 375-pixel mobile view, expanded tool arguments and checked the live cart.

The first external workflow stopped at the peanut trap when Gemini supplied no usable plan. A separate live browser request also reported a provider failure. Retrying the headline worked. The cause was not proven. Codex added a single bounded retry for unavailable or malformed plans before any writes, a test for a 503 followed by success, and direct handling of bare dish IDs. All 22 local tests passed. The owner did not manually implement or verify these changes.

The [first live run](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51065884550) failed before a refusal could be checked. The [external rerun](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51066380100) passed on be1839c. GitHub's runner used fresh users against Vercel and logged redacted tool traces. The ₹272 order reached PREPARING. In a separate cart, two portions stayed at ₹544 through the milder swap. Removal emptied the cart. Unknown restaurant and duplicate dish tests each asked one question. D0010 returned UNAVAILABLE and the ₹1 search had no matches. R007 preserved the address and waited for consent. ₹2,176 needed two approvals.

Codex also used the production demo in a browser, expanded the arguments, confirmed the order and observed ACCEPTED automatically at mobile width. Separate live HTTP signup and login checks returned secure HttpOnly cookies and the expected profile via MCP. The stream carries server-composed text chunks and live tool progress. Gemini supplies the plan. The owner has not completed the walkthrough. No official M6 result is claimed.

## 2026-12-23 · Codex · Prompt 4

The owner requested official live evals, adversarial MCP checks, fixes and a walkthrough record using free tiers only. Codex wrote both runners, structured telemetry, checker tests, patches and docs. Gemini 3.5 Flash-Lite interpreted live requests. The independent simulator used the official SDK and deterministic adversarial actions. The owner supplied the brief and original data. No hand-written owner implementation, owner verification or rehearsal is claimed.

Codex reproduced two lost-budget paths, over-budget error suggestions, invalid SDK error schemas, meal label matching and a cuisine misclassification. Mock plans isolate those parser paths. A separate live probe showed the actual Mumbai cuisine filter. Codex initially assumed each restricted menu had a safe option and corrected that after checking all R003 dishes. A new direct quantity shortcut left an unused mocked plan for the next test. Removing that stale mock fixed the test setup. TypeScript also exposed the inferred non-null restaurant ID on empty carts. Using rows.at(0) reflects the actual nullable result.

Offloaded files in the workspace delayed Git and dependency reads. Codex used a clean temporary checkout with npm ci and copied the edited sources into it. One test run read a partly copied JSON file. Another hit the 30-second timeout. With the copy complete, the build and all 31 tests passed at the normal limits. A separate local Express and PGlite run placed, tracked and cancelled a ₹272 order and rejected a foreign lookup. A local HTTP stub returned a long 429 after one saved task. The next invocation completed the second task without replaying the first. Stub results are excluded from live metrics.

Codex ran the public URL, inspected the structured checkpoints and independently counted 40 unique IDs, 18 placements, 191 calls, nearest-rank latencies and 12,999 reported tokens. The [failure log](EVAL_FAILURES.md) preserves the interrupted attempt, transport retries, SDK failures and honest misses. Codex checked Google's standard text rates and kept the five-task rerun separate from the full result. No paid tier or card was used.

The final independent SDK run completed 15/15 against production, including the real expiry wait. These are project-defined tasks. The competition grader was unavailable.

## 2026-12-23 · Codex · Verification and hardening

The owner chose free tiers without a card, requested ten-minute monitoring and no bonus features, and required a separate raw catalogue audit without changing the scorer. Codex wrote the audit, transport counters and retry handling, guardrail patch, tests, monitoring and walkthrough notes. The clean checkout used the same public main history because files in the owner's working directory had been offloaded. No owner implementation or rehearsal is claimed.

The raw audit found 23 Mumbai matches and no eligible match on the six other original misses. Codex checked the saved carts, questions, choices and placements against the official JSON. A failing test showed ₹92 suggestions under a ₹1 limit. Applying the remaining budget to all suggested quantities fixed it. IDs 5 and 34 now offer no unaffordable IDs. The unchanged scorer gave 34/40. Codex's separate 36/40 interpretation credits two safety-only refusals. The owner did not change the answer key.

Vercel rejected the old log window. Codex compared pmset sleep records with the original runner trace, added timing and retry diagnostics and inspected live logs during the rerun. The new run completed 40 tasks without client transport failures. One upstream Gemini 503 recovered. Two concurrent yes requests returned the same order ID in a local test. A separate live ₹2,176 test replayed the first yes, repeated the second concurrently and cancelled the single simulated order. Build and all 33 tests passed. The scheduled workflow succeeded on manual dispatch. A first npx stdio bridge attempt timed out. Directly launching the installed mcp-remote 0.19.1 binary listed eight tools and returned an empty cart. No Claude or Cursor GUI verification is claimed.

Gitleaks flagged a false positive on the public asks_again_above_2000 field reference in c730917, scripts/audit-intents.ts line 93. It reads the public intent flag. Codex verified the source, renamed the variable to requiredBehavior and quoted the line in this log, which triggered the same false positive again in 1ea073b. Codex removed the quote and recorded only those two exact historical fingerprints in .gitleaksignore. No credential was involved. No history was rewritten.

The evening hidden-sim run began before the Genie updates and finished after the real expiry deadline. All 15 scenarios passed on the live MCP endpoint. No commerce or MCP contract changes were made during the run. GitHub showed a public repository and commits dated 21, 22 and 23 December IST. Five distinct days are still pending.

## 2026-12-24 · Codex · Idle compute

The owner requested manual-only health checks to protect the free Neon allowance through January. Codex removed the schedule and verified the default-branch workflow through GitHub. A search of the deployment, workflows and application found another database probe in Docker and a browser timer that kept polling hidden or unattended tabs. Codex removed the Docker check and chose a 90-second inactivity cutoff. The earlier description of the poll covered tab closure but missed hidden tabs.

Codex added fake-timer tests for inactivity, resuming, cancellation of an in-flight request, page exit and cleanup. The build and 35 tests passed in the clean checkout. Codex ran the built chat in headless Chrome against local Express and seeded PGlite with an accelerated browser clock. Poll counts were zero without an order, one after placing, unchanged through idle time, two after a click and unchanged after cancellation. No Gemini or production database was needed for that test. The 2,345 ms observation is from the prior GitHub run. No dashboard consumption or third-party uptime service was verified.

## 2026-12-25 · Codex · Quotas and provider failures

Codex wrote the migration, limits and tests in a temporary clean checkout of main. Four new checks initially failed. The browser now receives two cookies, so the test client had to select twiggy by name. Local Express with PGlite verified two app instances, concurrent counters, 30 distinct rapid grader tokens, cleanup and model-free edits, approval, tracking and cancellation under mocked 429, 503 and timeout. Build and 40 tests passed. Codex checked schema v1 and applied the additive migration with the seed command, which verified 120 restaurants and 3,000 dishes. No dashboard changes or owner code assumed.

## 2026-12-25 · Codex · Live audit

Codex ran the public SDK, Inspector, Chrome in an isolated profile, 15 simulator scenarios and 40 official tasks. See LIVE_AUDIT.md. A first ₹2,000 test used the wrong city for R005 and correctly got UNAVAILABLE. The test now looks up the city. The first lifecycle sample skipped PREPARING after a time gap. Repeating with a temporary local sleep inhibitor observed all five states. No change to deployed timers. The audit found no preference memory or true server push. No human rehearsal, second network or private grader was used.

## 2026-12-25 · Codex · Paraphrases

Codex chose 30 phrasings, wrote the structured assertions and recorded all 13 initial misses in EVAL_FAILURES.md. Three new local tests failed first. One still failed because the turn controller treated an allergen-only request as vague even after extraction. After correction the build and 43 tests passed. The same live cases passed 30/30. No scorer, official sample, MCP contract or commerce change. The owner did not supply expected responses for the custom cases.

## 2026-12-25 · Codex · Clean checkout

GitHub returned public and 2026-12-21T04:58:29Z. Codex cloned 4d802b2 into a second temporary directory and used the README commands with a writable npm cache. npm ci --ignore-scripts installed 181 packages, build succeeded and 43/43 tests passed without credentials. Gitleaks 8.30.1 reported no leaks on the working tree and 46 commits across all refs with the two previously reviewed historical exclusions. A tar-pipe attempt scanned zero bytes and was discarded. A separate extracted tree also passed. Codex corrected outdated migration, per-instance quota and feature descriptions and removed unused NODE_ENV from the example. No history edits or owner attestations.

## 2026-12-25 · Codex · Final measurements

Codex ran the full benchmark and preserved the 32/40 result in EVAL_FAILURES.md. Live repeat probes varied. Mock plans reproduced the two new misses and a new regression test failed for each before the fixes. The original plan for ID 22 was unavailable. Codex verified 20 open Hyderabad matches in the supplied data. After a26418b, npm test passed 44/44 both locally and in another fresh public clone. The final public runs gave 15/15 simulator checks, 30/30 paraphrases and 34/40 strict, with zero observed violations. Codex counted 40 distinct IDs, 79 turns, 20 orders, 201 tool results and 12,618 reported tokens. Checking the saved refusal options against raw prices and allergens gave the separate manual 36/40 interpretation. No owner judgement or private score implied.

## 2026-12-25 · Codex · Walkthrough and submission

Codex refreshed the walkthrough, checked line references against the checkout and wrote a counted three-line draft using final strict results. The owner still needs to rehearse and attest personally. No submission, second network test or Hinglish implementation. The strict score and optional memory and push checks were not fully green.

## 2026-12-25 · Codex · Final build and live checks

The owner specified G2, G3, temperature zero and the regression gate. Codex tagged 4a5f8b6 as safe-before-g2-g3-20261225 before editing. Codex wrote the history lookup, signed offer flow, bounded SSE watches, polling recovery, Gemini setting, tests, probe and documentation. The memory rule uses one dish from the last 20 non-cancelled orders. No model sees past orders. MCP names, schemas, guardrails and the scorer stayed unchanged.

iCloud had offloaded local dependencies. The first local build could not resolve React types and the first test processes stalled. Codex installed the locked packages in a clean GitHub clone. The full suite initially exhausted the shared test server's request allowance. Giving the new tests their own server preserved production limits. The clean build and 50 tests passed, including isolation, changed allergy, price, closure, quantity budget, cancelled history, idle abort and fallback. The live probe checked an offer, a premature yes, a separate preview and approval, SSE cancellation and delivery. Codex then added an explicit assertion for the probe exhausting its stream count. Isolated Chrome showed a pushed update, idle pause, resume and a declined preview. A separate check blocked the watch in Chrome and verified the fallback poll. No owner rehearsal, separate network test or submission was delegated or claimed.

Against production 8d0c6e6, Codex ran hidden-sim (15/15 including real expiry), paraphrases (30/30) and all 40 official intents with --fresh (34/40, zero observed violations or transport failures). Comparing the strict rows with 4a5f8b6 found exactly the same misses, IDs 5, 6, 15, 20, 29 and 34. The saved rows gave 81 turns, 21 orders and 207 calls. Latency p95 increased from 4,222 to 5,767 ms. Temperature zero was accepted, but these results do not establish more consistent interpretation. No feature needed rollback. The three submission lines count 322 characters with LF breaks. The owner retains the attestation and submission.

## 2026-12-25 · Codex · Voice

Codex tagged 4e5bef3 before editing, built browser dictation and tap-to-read replies, and tested draft approval blocking and browser detection. The build and 52 local tests passed. On c594329, production passed 15/15 simulator cases, 30/30 paraphrases and 34/40 strict with zero violations. Intent 29 retried token creation after a timeout. The same six intents missed as before.

Codex used Chrome 145 on a temporary Android phone emulator against production. Synthetic audio through the emulator microphone produced “show me something spicy under 300 rupees” in a draft with zero messages. Sending returned three choices. Chrome exited during the first playback check. After reopening, the D0604 preview triggered native synthesis start and end events. A synthetic “yes” left Send disabled with one message. Tapping Yes, confirm placed the simulated order. With speech APIs disabled, a desktop Chrome check initially timed out waiting for Send. The repeat passed with hidden controls and typed approval. No physical phone, human recording, listening assessment or owner testing is claimed.

## 2026-12-25 · Codex · Hinglish

Only after the voice gate passed, Codex wrote five integration cases and saw all five fail before the interpreter change. The new parser handles selected Roman Hindi expressions with English food terms. No MCP tool, schema, commerce check or confirmation path changed. The build and 57 local tests passed. Running the same five tests on production 4a636be verified the supplied example, Jain and nut exclusions, milk, ETA and multi-portion budget refusals, and that haan cannot approve. The owner supplied the example and retains the physical phone check and submission.

The second deployment passed 15/15 hidden-sim (the injection case restarted with fresh users after a network error) and 34/40 official intents with zero observed violations. The 30 paraphrases scored 29/30 because case 15 timed out. An isolated retry of D0604 followed by “one more please” returned two portions for ₹544. The timeout cause remains unknown. The owner required 30/30 so Codex reverted 4a636be in 09be47b. The [five cases](https://github.com/Dharshanmv966/Twiggy-Genie/blob/4a636be/tests/hinglish.test.ts) remain in history. Git comparison against c594329 showed identical application code. The rollback build and 52 local tests passed. The three submission lines total 357 characters including two LF breaks.

## 2026-12-26 · Codex · Single Hinglish retry

The owner authorised one retry of the 25 December rollback. Codex tagged 12905c3 as safe-voice-before-hinglish-retry-20261226 and reverted 09be47b in a new commit. Git comparison confirmed the restored application matched 4a636be. The old 29/30 log, runner pacing and deadlines point to a token timeout before chat. Vercel could no longer provide logs for that window. The underlying cause remains unknown.

Codex compared both English plans with a model counter, moved the exact shortcuts ahead of the Hinglish check and added tests for model calls and timeout classification. The earlier runners could retry other failures. Codex narrowed retries, added phase and timing evidence and recorded the gate before running. No changes to scoring, model prompts, MCP contracts or commerce rules. [Diagnosis and results](EVAL_FAILURES.md#hinglish-retry).

Codex built and ran 59 local tests, then ran one production suite on 9455eb1. Hidden-sim passed 15/15, paraphrases 30/30, typed Hinglish 5/5 and official intents 34/40 with zero observed violations. No network timeout retry was used. Codex checked the saved 40 IDs, six misses and totals, updated the walkthrough and counted the submission text. The owner set the thresholds. No new handset test, walkthrough, attestation or portal submission was performed.
