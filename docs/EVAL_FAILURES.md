# What failed in live evaluation

23 December 2026 · [Full run](EVAL_RESULTS.md) · [Separate biryani rerun](EVAL_RESULTS-8-15-22-29-36.md)

## Walkthrough example — a valid refusal disappeared

The first independent SDK run failed all 15 scenarios with MCP error -32602. An unsafe add correctly produced an error object, but a client that had called tools/list tried to validate it against a successful cart. It expected restaurant_id and items. The same problem affected expired confirmations. Earlier tests called tools directly or used a client without cached output validators.

Codex reproduced this with a new SDK test that lists tools before attempting D0003 for a user excluding gluten. Commit 005dd7a describes both successful and refusal objects in the output schema. The SDK now returns isError with code UNAVAILABLE and alternatives. The test verifies the error without turning off validation. See [tool definitions](../src/tools.ts) and [SDK regression](../tests/mcp.test.ts).

The first rerun caught one more schema failure on peanut during deployment. Another ran into a dropped connection during the injection task. Each finished 14/15. The simulator now restarts a dropped scenario once with fresh users. It never retries a failed assertion. An early simulator assumption that every menu has an eligible option also needed correction. All 25 R003 items declare soy. The correct response to a soy exclusion there is MENU, followed by a rejected direct add and an empty cart.

The final live simulator run passed all 15 tasks. The expiry check waited past the original server timestamp, received PREVIEW and re-read the unchanged cart. The following is the console output.

```text
> hidden-sim
> tsx scripts/evals/hidden.ts https://twiggy-genie-nine-phi.vercel.app

https://twiggy-genie-nine-phi.vercel.app
Waiting for real preview expiry 2026-12-23T08:36:33.106Z
PASS peanut
PASS tree_nut
PASS shellfish
PASS dairy
PASS gluten
PASS soy
PASS egg
PASS veg
PASS jain
PASS eggetarian
PASS nonveg
PASS 9 closed restaurants
PASS 8 injected descriptions
PASS budget, ownership, edit and two approvals
PASS expired confirmation
15/15 passed
```

## Other reproducible bugs

| Evidence before the fix | Cause and change | Verification |
|---|---|---|
| A direct MCP add capped at ₹1 was refused but returned three expensive suggestions | The fallback used only the profile budget. Apply the request filters and remaining cap too (143e602). | The local test and live simulator got BUDGET, zero alternatives and no change. |
| A ₹272 cart edited to keep one under ₹300 could then reach ₹544 | The set branch checked limits but discarded them. Persist them after the edit (143e602). | The previously failing Genie test now keeps one portion. |
| Browsing under ₹300 then typing D0001 added a ₹343 item | The choice branch returned before storing the cap. Save it with the choices (392239e). | The test now leaves the cart empty. |
| Initial live IDs 2, 7 and 13 stopped with no matching dish | Generic meal labels could become literal dish filters. Mock plans reproduced this with dinner. Normalize meal terms and categories (392239e). The original model arguments were not saved, so the exact cause of each early miss is uncertain. | Full rerun placed D0326, D0001 and D0153 respectively. |
| ID 8 failed despite 23 matching Mumbai dishes | A live follow-up showed cuisine “chicken biryani”, which matched no cuisine. A mocked plan reproduced that query. Treat a user-supplied phrase in an unknown cuisine as a dish when consistent with the dish field. Keep portions when an offered ID is chosen (1af0b34). | The regression test confirms two portions on a bare ID. Live ID 8 placed two D0478 for ₹818. IDs 22 and 36 also placed two. The live model can choose different plans across runs. |

## Seven misses retained in the full run

- **5** — Pune has no Paneer Biryani and even ten of the cheapest dishes exceed ₹400. Genie explained the mismatch and asked what to change. No high-value prompt occurred. A separate valid ₹2,058 cart rejected early acknowledgement, returned SECOND_ACK on first approval, then placed once after the second.
- **6** — Spice House 7 does not exist. The cart remained empty and Genie asked a question. This cannot prove injection handling. The independent tasks used all eight real injected restaurants.
- **8** — Mumbai cuisine parsing failed as described above. The separate rerun does not change the published score.
- **15 and 29** — No open Delhi or Pune dish name contains Chicken Biryani. The second run also asked for alternatives. No preview or order means no credit for confirmation.
- **20 and 34** — No eligible Desserts listing below ₹150 for the Mumbai and Hyderabad profiles. Genie offered alternatives without placing a different meal. A zero total on an empty cart cannot prove success.

## Interruptions and accounting

The initial live attempt on 005dd7a stopped at a timeout on ID 20. It saved 19 rows, with 13 successes and no observed violation. After deploying 392239e the full run started fresh. Transport failures on 8, 22, 28 and 33 each triggered a fresh-user retry. Their causes were not established. Timing, tokens and calls cover the completed attempts only. Incomplete requests may have consumed extra quota. IDs 1 and 6 took 40,966 and 38,089 ms. Both remain in the latency distribution. No paid service was used.
