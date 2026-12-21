# Decision log

## 2026-12-21 · Requirements

- Preserve the existing GitHub initial commit. GitHub reported a public repo created at 10:28:29 IST on 21 Dec.
- Use the owner's expanded Twiggy brief. The public sample concerns store support. Avoid borrowing any contracts or data from it.
- Prioritise a deployed order on day two per Prompt 0, ahead of the later suggested schedule. Aim for 25 Dec because the two deadline sources disagree.
- Keep route names and dataset mappings open until verified. The proposed architecture assigns enforcement to shared commerce functions so external clients receive the same protection.

## Next decision

Date, alternatives, reason, trade-off and evidence to revisit.

## 2026-12-21 · Catalogue identity

Use JSON for imports because arrays and booleans are explicit. Keep the CSV for comparison. Retain every official ID and spice value, including zero. Keep mismatched sample requests intact and record discrepancies in evals rather than silently changing their targets.

## 2026-12-21 · Deployment foundation

Use the project default of one Node process and a persistent SQLite volume for local verification. Do not publish a stateless deployment that loses users on restart. Run the first migration and catalogue import in one transaction before listening. Preserve subsequent changes and fail startup if catalogue counts drift. Treat the eval budget as rupees like the dataset, store integer paise, and issue isolated opaque tokens with a 24-hour lifetime. This lifetime is a local choice for authentication, independent of order confirmation expiry.
