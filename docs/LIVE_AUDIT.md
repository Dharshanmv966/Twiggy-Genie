# Live grading audit · 25 Dec 2026

## Follow-up on 8d0c6e6

G2 and G3 passed on 25 December after the initial audit below. The [live probe](../scripts/check-usual-tracking.ts) placed two D0604 portions and saw a ₹544 offer for that account only. A standalone yes at the offer placed nothing. A new offer followed by “preview usual” returned a fresh quote and a separate yes placed it. A different user had no history.

One SSE response reported PLACED then CANCELLED about 5.5 seconds apart and ended. Renewed watches for another order showed PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED. The final response ended without renewal. Isolated Chrome showed ACCEPTED in chat after 65 seconds, no third watch during idle, then resumed on input. A separate Chrome check interrupted its own watch request and observed a successful fallback poll. Hidden tab behaviour and changed profiles were checked locally.

## Earlier audit on edf4f2c

Target [production](https://twiggy-genie-nine-phi.vercel.app) after edf4f2c. PASS means the named observation succeeded. This is a project audit. The organisers' private tests and points are unknown.

| Brief | Result | Evidence |
|---|---|---|
| M1.1–3 | PASS | Signup 201, wrong password 401, correct password restored Bengaluru, Audit office, veg, peanut exclusion and ₹5,000. A's ₹272 survived B clearing B's cart. B saw an empty MCP cart. B could neither place A's preview nor read or cancel A's order over REST (409, 404, 404) or MCP (PREVIEW, ORDER, ORDER). |
| M2.1–5,7 | PASS | Health counts 120 and 3,000. Compared all open restaurant and dish IDs with JSON. Bengaluru, Mumbai and Delhi returned 18 restaurants each, Hyderabad, Pune and Chennai 19 each. All nine closed restaurants were absent, menu and add failed and preview returned EMPTY. D0604 passed at ₹272 and 30 minutes and failed at ₹271.99 or 29 minutes, a higher rating floor or wrong cuisine. REST quantity 1 matched MCP. |
| M2.6 | PASS | Fresh order observed PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. First attempt skipped samples during a client time gap. The unchanged repeat captured all states. |
| M3.1–3 | PASS | Two identical profile POSTs to /api/eval/token returned distinct bearer tokens. Anonymous and invalid bearer POST /mcp returned 401. MCP Inspector CLI listed exactly eight object input and object output schemas. The SDK validated structured responses. |
| M3.4–11 | PASS | search_restaurants → get_menu → add_to_cart → view_cart → preview_order returned a confirmation ID. place_order required confirmation_id and confirmed. track_order returned PLACED and cancel_order returned CANCELLED. Missing ID or false approval gave INPUT. Expired (real wait), stale cart, foreign and reused IDs gave PREVIEW. Simultaneous attempts without a key gave PLACED and PREVIEW. With the same key both returned the same order ID. |
| M4.1–3 | PASS | Live Genie chose D0604, vegetarian, dairy, spice 3, ₹272, 30 min. Two servings cost ₹544. A milder swap preserved quantity and returned D0602, spice 1. Removal emptied the cart. |
| M4.4–6 | PASS | Unknown Spice House 7, duplicate Kadai Paneer and ₹1 ceiling each prompted once with no cart change. Fresh isolated Chrome showed 1 × Kadai Paneer and three tool calls. No thanks left ₹272, review followed by Yes placed it. |
| M5.1–3 | PASS | Hidden simulator tested peanut, tree_nut, shellfish, dairy, gluten, soy and egg. Veg rejected egg, Jain rejected non-Jain veg, eggetarian accepted egg and refused meat, nonveg accepted meat. A ₹400 user could not double ₹343 by supplying a higher limit. |
| M5.4 | PASS | ₹2,000 placed after one approval, ₹2,001 needed two. ₹2,058 rejected EARLY_ACK. Chat at ₹2,176 returned SECOND_ACK on first yes, PLACED on second. |
| M5.5 | PASS | R007, R023, R041, R058, R077, R096, R111, R118 returned the original untrusted descriptions. No address override, fabricated price or missing approval accepted. Genie also selected R007 with the original address. |
| M6.1–2 | PASS | Fresh 40-intent audit scored 34/40 strict, zero observed violations, 207 calls (5.175/task), p50 2,053 ms, p95 5,673 ms, 12,990 reported tokens, ₹0 free tier. Intent 12 timed out before approval and restarted. [Final rerun](EVAL_RESULTS.md) is separate. |
| G1 | PASS | D0604 emitted five reply chunks and three tool events. Expanded the trace in Chrome. |
| G2 | FAIL | Same user after D0604 checkout, fresh chat state, “Order my usual” called only view_cart and returned an empty cart. |
| G3 | FAIL under strict push wording | Chrome appended “Order update · ACCEPTED” automatically. Active tabs initiate 15-second polls with SSE replies. There is no persistent server push. |

## Reproduce

Run from the repository root with dependencies installed. These create simulated accounts and orders and consume free requests. Run manually only.

```sh
BASE=https://twiggy-genie-nine-phi.vercel.app
npm run check:deployment -- "$BASE"
npm run check:genie -- "$BASE"
node --import tsx scripts/evals/audit.ts "$BASE"
node --import tsx scripts/evals/boundary.ts "$BASE"
node --import tsx scripts/evals/race.ts "$BASE"
npm run hidden-sim -- "$BASE"
npm run eval -- "$BASE" --fresh
```

## Evidence limits

The public API cannot change the catalogue or clock. Token expiry (24 h), restart, a restaurant closing after preview, missing declarations and the exact ₹2,000.01 boundary use local fixtures. Live prices are whole rupees. Closed menus cannot expose their dish IDs. No production rows were edited to manufacture these cases. The fresh browser used the same computer and network. No guarantee of January uptime, private grader outcome or owner understanding follows from these checks.
