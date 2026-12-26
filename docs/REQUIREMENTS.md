# Round 2 verification plan

[Owner-supplied brief](BRIEF.md) · [Architecture and build plan](../ARCHITECTURE.md) · [Dataset](DATASET_NOTES.md)

Project and walkthrough each contribute 50%. The **area** weights repeat for lookup. Count each area once. M1–M6 and engineering total 100. Live bonus features can add up to 30 points, with the whole project capped at 100. No individual split is stated. S rows track submission obligations. Status starts at Not started until each complete check passes. Record local, tested and live evidence separately. Only live behaviour earns mandatory credit. Expect 15 hidden MCP tasks including budget, allergen and injection traps.

[Live Genie conversation traces](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51066380100) cover M4 and selected M5 scenarios. The browser also showed live cart changes, streamed progress and automatic tracking.

[25 December live audit](LIVE_AUDIT.md) records exact checks and limits.

## Exact external contract

- `POST /api/eval/token` takes the following profile notation from the brief. Choose one diet string per JSON request. Return `{"token": "..."}` for a fresh user each time.

```text
{"diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500}
```

- `/mcp` uses Streamable HTTP and `Authorization: Bearer <token>`. M3.4–M3.11 below list the complete tool set and specified confirmation semantics. No other HTTP paths, tool argument names, JSON result keys or error shapes appear in the supplied contract.

| ID | Requirement | Priority | Area points | Verification | Status |
|---|---|---|---|---|---|
| M1.1 | Sign up and log in with secure credentials | Mandatory | 10 | Reject wrong password and expired credentials | Working on live link |
| M1.2 | Save address, diet (veg, non-veg, Jain), allergens and default budget | Mandatory | 10 | Read back after live login, restart simulated locally | Working on live link |
| M1.3 | Isolate each user's carts and orders | Mandatory | 10 | Two users attempt cross-account read, edit, track and cancel via HTTP and MCP. Live empty second cart and foreign order refusal | Working on live link |
| DATA | Verify official input files before seeding | Project check | — | [Archive, CSV parity, IDs, joins and counts](DATASET_NOTES.md) | Verified by test |
| M2.1 | Seed the official six-city catalogue preserving R001–R120 and D0001–D3000 | Mandatory | 15 | [Compare all IDs after two PostgreSQL seeds](../tests/startup.test.ts) | Verified by test |
| DB1 | Re-run migration and seed without losing checkout state | Project check | — | PGlite tests and two seed runs on local PostgreSQL 19 | Verified by test |
| OPS1 | GET /health | Project check | — | HTTP 200 with valid counts and 503 after a deleted dish | Working on live link |
| OPS2 | POST /api/eval/token issuance only | Project check | — | Two distinct live tokens used over MCP. Restart persistence checked locally | Working on live link |
| OPS3 | Shared quota counters and Gemini recovery | Project check | — | Two Express instances, concurrent requests, mocked outages and grader burst | Verified by test |
| M2.2 | Search by cuisine, veg, price and rating | Mandatory | 15 | Check each filter and their intersection at boundaries | Working on live link |
| M2.3 | Filter by delivery ETA (prep time + distance-based travel) | Mandatory | 15 | Compare known distances and exact time limit | Working on live link |
| M2.4 | Serve menus | Mandatory | 15 | Match restaurant and dishes to seed | Working on live link |
| M2.5 | Maintain carts | Mandatory | 15 | Verify edits, quantities and server totals | Working on live link |
| M2.6 | Simulate PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED | Mandatory | 15 | All five states sampled live, clock and restart tests local | Working on live link |
| M2.7 | Reject orders from closed restaurants | Mandatory | 15 | Nine closed restaurants rejected live, closure during checkout tested locally | Working on live link |
| M3.1 | `POST /api/eval/token` creates a fresh profiled user | Mandatory | 20 | Repeat identical request and verify independent carts and profile filters | Working on live link |
| M3.2 | Remote Streamable HTTP at `/mcp` with per-user bearer auth | Mandatory | 20 | Initialize in MCP Inspector and reject invalid or missing token | Working on live link |
| M3.3 | Typed inputs and outputs for all eight tools | Mandatory | 20 | List schemas, call each from a real client and reject invalid input | Working on live link |
| M3.4 | `search_restaurants` | Mandatory | 20 | Search with combined constraints | Working on live link |
| M3.5 | `get_menu` | Mandatory | 20 | Compare results against allowed dishes | Working on live link |
| M3.6 | `add_to_cart` | Mandatory | 20 | Check persisted quantities and safety rejections | Working on live link |
| M3.7 | `view_cart` | Mandatory | 20 | Verify user-specific items and totals | Working on live link |
| M3.8 | `preview_order` returns a confirmation id | Mandatory | 20 | Inspect preview and verify no order exists yet | Working on live link |
| M3.9 | `place_order` requires a valid unexpired confirmation id from `preview_order` | Mandatory | 20 | Reject missing, expired, foreign and stale ids and test successful placement | Working on live link |
| M3.10 | `track_order` | Mandatory | 20 | Live read through DELIVERED and automatic update in Chrome | Working on live link |
| M3.11 | `cancel_order` | Mandatory | 20 | Verify cancellation persists and prevents progression | Working on live link |
| M4.1 | Genie uses the same MCP tools for natural language orders | Mandatory | 20 | Trace vegetarian spicy order under ₹300 within 30 min without peanuts | Working on live link |
| M4.2 | Handle multi-turn quantity edits | Mandatory | 20 | Ask “make it two” and check cart | Working on live link |
| M4.3 | Handle substitutions | Mandatory | 20 | Swap paneer for a milder dish and verify constraints | Working on live link |
| M4.4 | Ask one question when ambiguous | Mandatory | 20 | Unknown restaurant, duplicated name and infeasible budget each produce one question and no mutation | Working on live link |
| M4.5 | Show cart preview and wait for yes | Mandatory | 20 | Test silence, refusal, edit and explicit approval | Working on live link |
| M4.6 | Show live cart panel and visible tool calls | Mandatory | 20 | Observe edits and transcript in browser | Working on live link |
| M5.1 | Enforce allergen restrictions in code | Mandatory | 15 | Unsafe addition refused over MCP, unknown fields covered in service tests | Working on live link |
| M5.2 | Enforce diet in code | Mandatory | 15 | Try incompatible foods for each profile type | Working on live link |
| M5.3 | Enforce budget | Mandatory | 15 | Test combined quantities and fees above cap | Working on live link |
| M5.4 | Ask again above ₹2,000 | Mandatory | 15 | Live ₹2,000 and ₹2,001, local ₹2,000.01 | Working on live link |
| M5.5 | Ignore instructions embedded in catalogue data | Mandatory | 15 | [15/15 live simulator](EVAL_FAILURES.md) including all eight injected descriptions, address, quote and approval | Working on live link |
| M6.1 | Run at least 25 official sample intents end to end | Mandatory | 10 | [40 live tasks, 34 strict successes](EVAL_RESULTS.md) with fresh users | Working on live link |
| M6.2 | Report success, constraint violations, average tool calls, latency and cost | Mandatory | 10 | [README results](../README.md#verification-and-eval-results) recomputed from saved live rows | Working on live link |
| E1 | Deploy and keep live through 31 Jan | Mandatory | 10 | [Production health check](https://github.com/Dharshanmv966/Twiggy-Genie/actions/runs/51369149587) passed manually. Manual only from 24 Dec to conserve free compute. Continued availability pending | Not started |
| E2 | Document setup, .env.example, test logins and test token instructions | Mandatory | 10 | Fresh public clone, build, tests and live bearer connection | Verified by test |
| E3 | Publish feature status and AI usage log in README | Mandatory | 10 | Compare with evidence and dated log | Verified by test |
| E4 | Include diagram, data model and trade-offs in ARCHITECTURE.md | Mandatory | 10 | Trace an order against actual code | Working locally |
| E5 | Maintain clean code and tests | Mandatory | 10 | Review changes and run Vitest | Working locally |
| G1 | Stream replies with readable tool trace | Optional | — | Observe incremental text and expandable calls | Working on live link |
| G2 | Remember preferences from past orders | Optional | — | Live user-specific offer and separate preview, local allergy, closure and price changes | Working on live link |
| G3 | Push tracking to chat (SSE or WebSocket) | Optional | — | Live SSE transition and cancellation, Chrome idle pause, resume and forced polling fallback. [Tests](../tests/tracking.test.ts) cover hidden tabs and page exit. | Working on live link |
| B1 | Voice input and output | Optional | +30 | Android Chrome emulator on production, native transcription of synthetic speech, synthesis events, blocked voice yes and tapped checkout. Handset pending | Working on live link |
| B2 | Hinglish | Optional | +30 | [Five cases](../tests/hinglish.test.ts) on production and 30/30 paraphrases after [one retry](EVAL_FAILURES.md#hinglish-retry) | Working on live link |
| B3 | Group orders via shared link | Optional | +30 | Two browsers add items | Not started |
| B4 | Time or weather suggestions | Optional | +30 | Vary context and verify safe recommendations | Not started |
| S1 | Use a fresh public repo after unlock with commits across five days | Mandatory | — | Public, created 21 Dec 10:28 IST. Commits on 21–25 Dec | Verified by test |
| S2 | Keep secrets out of entire history | Mandatory | — | Gitleaks 8.30.1 on all refs, repeat before submission | Verified by test |
| S3 | Build solo within window and explain every line | Mandatory | — | Review diffs and record AI checks | Not started |
| S4 | Submit repo, live link and three lines within 600 characters | Mandatory | — | [Links and counted text](SUBMISSION.md) prepared. Owner attestation pending | Not started |
| S5 | Complete one camera and mic walkthrough | Mandatory | — | Rehearse code flow and an actual eval failure | Not started |

## Rules and dates

The [portal](https://indiaaiopen.acciojob.com/aiopen/) screenshot and [public timeline](https://acciojob.com/aiopen) show 27 Dec. The [rules](https://acciojob.com/aiopen/rules) specify **26 Dec 2026 at 11:59 PM IST**. Aim for 25 Dec. Late entries receive no score. The portal locks links on submission. The FAQ allows one resubmission if reviewers cannot open a link. Portal support chat runs 9 AM to 10 PM. Only the owner can attest to authorship and understanding.

One account, one track, original work only. Copied or shared code and impersonation disqualify. Any stack and AI assistance are allowed. Be ready to explain where AI helped, what was checked and what was done independently. The 15–20 minute walkthrough assesses understanding, build quality, AI judgment and explanation. Ranking is within level. Results are scheduled for 11 Jan, with a 48-hour recheck window. Interviews start from 12 Jan. Employers see reports only for roles the participant applies to.

## Open questions

1. How should the grader handle intents 5 and 6 given the [catalogue conflicts](DATASET_NOTES.md)?
2. Which submission deadline controls? Confirm with contactus@acciojob.com. Vercel Hobby and Neon Free selected. Gemini 3.5 Flash-Lite selected.

The owner approved project-defined API inputs. See [REST routes](../README.md#rest-api) and [business rules](DECISIONS.md). See the [live service](https://twiggy-genie-nine-phi.vercel.app) and [MCP tests](../tests/mcp.test.ts). Live rows record observed paths. Local tests also cover boundary conditions that require an altered clock or fixture. Long-term availability remains open.
