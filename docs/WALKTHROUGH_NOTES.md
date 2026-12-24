# Walkthrough notes

Rehearse with a fresh demo account and fictional data. Start with the order, then show one failed attempt. Leave time to explain what the tests cannot prove.

## 1. Follow one order

1. In [the React app](../web/main.tsx), ask for something spicy, vegetarian, peanut-free, under ₹300 and within 30 minutes. [The browser client](../web/api.ts) posts to `/genie` and reads streamed events.
2. [The HTTP handler](../src/genie/http.ts) checks the session and signed conversation state. [The SDK client](../src/genie/client.ts) connects to `/mcp` using that user's bearer token. [The turn controller](../src/genie/turn.ts) reads view_cart first.
3. [Gemini](../src/genie/provider.ts) extracts a proposed plan from the message. [The interpreter](../src/genie/interpret.ts) validates it and tightens explicit constraints. For this example, the price ceiling is 29,999 paise, spice at least 3 and ETA at most 30. Menu prose never goes to Gemini.
4. search_restaurants runs through [MCP](../src/mcp.ts), [typed tools](../src/tools.ts) and [catalogue filters](../src/catalogue.ts). Search intersects profile and request limits. The live example found R025, D0604 Kadai Paneer, ₹272, spice 3, 30 minutes. It declares dairy. That matters for another user.
5. add_to_cart writes in a transaction. [Commerce](../src/commerce.ts) recomputes the cart, validates the price, ETA, diet and exclusions and rolls back an invalid edit. preview_order returns the exact quote and a ten-minute ID. The UI shows items, total, ETA, restrictions and destination. Stop here and show that no order exists.
6. Say “yes”. Genie calls place_order with the preview ID as its retry key. The database records one order, consumes the preview and clears the cart together. track_order derives status from elapsed time. The visible chat polls an active order every 15 seconds and pauses after 90 seconds of inactivity. cancel_order only works while PLACED or ACCEPTED.

## 2. Why confirmation belongs in code

A model can misunderstand a user or follow misleading text. The server generates a random ID and stores the user, exact quote, expiry and prompt flag in PostgreSQL. A new preview replaces the old one. Editing invalidates it. Placement locks the user row and compares the current quote again. Missing, foreign, stale and expired IDs cannot create an order. A repeated key with the same owner and confirmation can retrieve the existing order even after consumption. It does not create a second one. An external client must still obtain real consent. The server cannot see what that client showed its human.

## 3. Ask or act

- “Make it two” with an empty cart has no target. Ask which dish and leave the cart untouched. For several matching dishes, show distinct IDs and wait for a choice.
- “Something spicy under ₹300 within 30 minutes” supplies enough constraints to search. A fitting match can enter the cart and be previewed. That still requires a separate yes. A failed search asks what can change. It cannot relax a profile restriction.

## 4. Show one failure

Open [the original run](EVAL_BASELINE.md) at ID 8. The agent found no Mumbai chicken biryani. [Independent raw JSON analysis](../scripts/audit-intents.ts) finds 23 IDs. A follow-up trace showed Gemini had put “chicken biryani” into the cuisine filter. The catalogue cuisine was “Biryani”. In [interpret.ts](../src/genie/interpret.ts) an unknown cuisine phrase copied from the user's text can become the dish name. A mocked plan reproduces the old failure. The [live rerun](EVAL_RESULTS-8-15-22-29-36.md) placed two D0478 at ₹818. Delhi and Pune still had no matches. Explain why substituting a different dish silently would be wrong.

## 5. Authentication and isolation

[auth.ts](../src/auth.ts) uses salted scrypt for passwords and stores a digest of a random 24-hour token. The browser receives an HttpOnly cookie. External tests use POST /api/eval/token for a new profile and send a bearer token. [app.ts](../src/app.ts) derives the user from that credential. User IDs in a tool request cannot select a different cart. Cart queries use the owner, and order queries use both owner and order ID. [MCP tests](../tests/mcp.test.ts) try foreign IDs.

## 6. The second yes, step by step

1. [commerce.ts, cart, line 59](../src/commerce.ts#L59) sets requires_second_ack only above 200,000 paise. Exactly ₹2,000 needs one approval. The profile budget still wins.
2. For a ₹5,000 profile, eight D0604 cost ₹2,176. [preview](../src/commerce.ts#L109) stores the quote with prompted initially zero.
3. The [yes branch](../src/genie/turn.ts#L96) sends confirmed=true with second_ack=false. [place, lines 137–178](../src/commerce.ts#L137-L178) checks owner, retry key, expiry and quote. An attempt to send the second acknowledgement first fails with EARLY_ACK.
4. The first normal approval updates prompted to 1 and returns null from the transaction. SECOND_ACK is raised **after commit**. Throwing inside would roll back the prompt. No order exists yet.
5. Search for `e.code === 'SECOND_ACK'` in [turn.ts, line 246](../src/genie/turn.ts#L246). Genie retains the same preview and records ack=true in signed conversation state. Replaying the first request still lacks the second acknowledgement.
6. A second standalone yes sends second_ack=true. Only then can the transaction insert the order. In the live replay check, concurrent second approvals returned one order ID. The test cancelled it.

## 7. Empty and missing allergen data

An explicit [] means the dataset declares none. Missing or malformed information is unknown and cannot satisfy an allergy restriction. See eligible in [catalogue.ts](../src/catalogue.ts). A vegetarian flag alone says nothing about peanuts. No catalogue record proves the absence of cross-contact.

## 8. What to improve

Persist redacted timing evidence longer, test more ambiguous phrasing, give the user clearer ways to change constraints, and monitor free database consumption. Health checks are manual to protect free compute. An outage can go unnoticed. A city-average destination is approximate. The model can still misclassify requests. A failed checkout response warrants an identical retry or an order check before any new checkout.

## 9. Claims to avoid

- Never claim a perfect score, the private grader's result, guaranteed uptime through January, or an exact cause for each historical network failure.
- Never claim every client UI was tested. Inspector and SDK evidence differ from configuration instructions for Cursor and Claude Desktop.
- Never claim testing from a fresh incognito device, five days of commits, owner rehearsal or submission until independently completed.
- Never claim all dietary information is known, real food safety, real delivery, or that an external assistant cannot misrepresent user consent.
- Never claim a continuous status push connection, production-scale concurrency tests, paid hosting, bonus features or zero AI assistance. Explain the [AI usage record](AI_USAGE.md) accurately.
