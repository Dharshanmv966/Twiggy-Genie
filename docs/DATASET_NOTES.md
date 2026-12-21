# Official data intake

No catalogue or sample-intent files were present in the workspace, GitHub tree or supplied attachments on 21 Dec. The public site showed a different sample challenge. No substitute data was used.

| Topic | Stated in brief | Still to verify from files |
|---|---|---|
| Catalogue | JSON and CSV, 120 restaurants, 3,000 dishes, six cities | File layout, keys, joins, city names and counts per city, format parity |
| User tasks | 40 intents with expected outcomes | Format, labels and coverage of edge cases |
| Food | Cuisine, veg/non-veg, Jain-friendly, allergens, spice level | Exact encodings, egg information, missing versus empty allergens, spice scale |
| Numbers | Price, prep time, rating, location | Currency and time units, rating range, coordinate precision |
| Delivery | ETA uses prep plus distance-based travel | Availability, hours, delivery fee, travel assumptions and presence of stored ETA |
| Text | Some descriptions contain prompt injections | Identify representative cases for regression tests without executing embedded instructions |

Once the official files arrive in `data/`, record provenance and checksums, inspect types and missing values, compare JSON and CSV, count distinct records by city and flag duplicate keys, orphan dishes, impossible values and inconsistent units. Keep unknown safety data explicit. Counts above are expectations only.
