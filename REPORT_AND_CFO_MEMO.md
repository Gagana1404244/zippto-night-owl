# Zippto Night Owl — Executive Report & 1-Page CFO Memo

> **Dataset:** `zippto_night_owl_v1.1` · 3 Aug – 22 Nov 2026 (16 weeks; launch 28 Sep 2026 IST) · 340,249 raw rows → **316,981 clean delivered orders**

---

## 1-Page CFO Memo (M6)

**TO:** Chief Financial Officer, Zippto  
**FROM:** Data Analytics (Gen AI)  
**DATE:** 25 December 2026  
**SUBJECT:** Night Owl Verdict — **End Free Delivery Immediately & Consolidate Low-Density Cities**

### Decision: Conditional Go (Do **NOT** Kill All Nights)
Zippto Night Owl **lost ₹6.32 Lakh over its first 8 weeks** (`₹−21.52/order` on the cost-sheet formula; `₹−24.36/order` net of 22% refund margin drag). However, shutting down the entire program would destroy a profitable core business in Bengaluru and Mumbai.

**Recommended Action Plan (effective Week 17):**
1. **End free night delivery immediately** and restore the standard **₹25 night delivery fee** for 100% of users.
2. **Keep all 8 night-enabled stores open** in **Bengaluru** (4 stores) and **Mumbai** (4 stores).
3. **Consolidate Gurugram & Hyderabad** from 4 night-enabled stores each to **2 hub stores each** (or pause overnight if delivery SLA breaches 15 min after consolidation).

**Expected P&L Impact (8-week basis / annualized):**
- Current trajectory (16 stores, 50% free delivery): **₹−6.32L / 8 wks** (`−₹41.1L/yr`)
- Restore ₹25 fee only (16 stores): **₹−2.41L / 8 wks** (`−₹15.7L/yr`, 62% loss reduction)
- Keep BLR + MUM only @ ₹25 fee: **+₹1.49L / 8 wks** (`+₹9.7L/yr`)
- **Recommended: BLR + MUM (8 stores) + GUR/HYD 2-hub consolidation @ ₹25 fee:** **+₹2.10L / 8 wks** at 90% hub retention (`+₹13.7L/yr`) — up to **+₹2.74L / 8 wks** at 100% retention (`+₹17.8L/yr`)

### Three Pieces of Evidence
1. **Fixed store density — not unit economics — drives the loss.** Every night order generates **+₹48.71 variable contribution margin** before the fixed ₹2,300/store-night cost (`+₹61.99/order` at the ₹25 delivery fee). Breakeven is **37.1 orders/store-night** at ₹25 fee vs **61.7** with free delivery. **Bengaluru (45.0/night)** and **Mumbai (40.1/night)** already clear the ₹25-fee breakeven; **Gurugram (23.4/night)** and **Hyderabad (22.6/night)** run 37–39% below breakeven, causing **84% of all night losses** (`₹−5.29L` of `₹−6.32L`).
2. **Free delivery burned ₹25/order and its lift decayed to zero.** Over all 8 weeks, free delivery lifted night orders/user by **+14.85%** (`0.7467 vs 0.6501, p = 1.66×10⁻¹⁰`), driven by frequency (`+13.0%`), not new-user conversion (`+0.35 pp, p = 0.38`). Critically, lift suffered steep **novelty decay**: **+36.6% in W9 → +12.1% in W11 → +7.5% in W15 → −0.03% in W16** (slope `−4.26 pp/wk, p = 0.0022`). In Week 16, Zippto paid ₹25/order for **zero incremental demand**.
3. **Growth's "daytime habit" hypothesis is unsupported by the data.** Post-launch daytime ordering is nearly identical between night shoppers and non-night shoppers (**3.44 vs 3.44 orders/user**; DiD = `−0.053, p = 0.089`). Even in the randomized experiment, free night delivery produced no statistically significant daytime spillover (`+0.95%, p = 0.275`).

### Key Risks & Mitigations
- **Consolidation radius & SLA risk:** Serving Gurugram/Hyderabad from 2 hubs increases rider distance and may push night on-time % below the current `80.31%` (15-min SLA) and raise refund rate (`2.72%`). *Mitigation:* Pilot 2-hub consolidation for 2 weeks; revert to overnight pause if on-time drops below `72%` or retained volume drops below `37 orders/store-night`.
- **Rebound churn on removing free delivery:** Although W16 lift hit `−0.03%`, removing an entitlement can trigger short-term friction among frequent night buyers (`85.72%` repeat rate). *Mitigation:* Grandfather 10-day notice and keep `NIGHT15` targeted promo capped on baskets ≥ ₹600.
- **Experiment tenure imbalance & SUTVA:** Treatment users had slightly shorter tenure (`253.6 vs 256.6 days, p = 0.0088`). Though operationally tiny (~3 days) and pre-orders/pre-GMV balanced (`p = 0.83 / 0.53`), household sharing or word-of-mouth could subtly attenuate W15–W16 lift.

---

## M1. Data Quality Audit Summary

| Step | Rows In | Delta | Rows Out | Issue & Fix |
|---|---:|---:|---:|---|
| Raw `orders.csv` | 340,249 | 0 | 340,249 | 16 weeks (3 Aug – 22 Nov 2026); mixed statuses |
| City normalization | 340,249 | 0 | 340,249 | Fixed **102,359** rows across 9 non-canonical aliases (`Bombay`, `Bangalore`, `BLR`, `Gurgaon`, `Hyd`, casing/whitespace) |
| UTC → IST conversion | 340,249 | 0 | 340,249 | Converted **102,224** `legacy_pos` rows ending in `Z` (+05:30). Prevents **12,164** post-launch delivered orders from being misclassified between night and day |
| Deduplication (`order_id`) | 340,249 | −3,702 | 336,547 | **1,133** exact duplicates + **2,569** non-exact duplicates differing only in city alias / `source_system` format |
| QA test orders | 336,547 | −900 | 335,647 | Removed `is_test = True` (`C_TEST_QA`; 917 raw rows incl. 17 dupes) |
| Separate refunds | 335,647 | −10,005 | 325,642 | Negative `gmv` rows with `-R` suffix linked back to delivered orders (0 orphans, avg 60% of GMV) |
| Exclude cancelled | 325,642 | −8,661 | **316,981** | Standard denominator: delivered orders only |

---

## M3. The 12 Business Questions (Quick Reference)

1. **Delivered orders after cleaning (16 weeks):** `316,981`
2. **Net GMV by city since launch (ranked):** 1. Bengaluru `₹32,123,771.74` · 2. Mumbai `₹29,164,027.49` · 3. Gurugram `₹17,017,372.66` · 4. Hyderabad `₹16,815,852.52`
3. **Night share of orders since launch:** `16.89%` (`29,343 / 173,726`)
4. **AOV (GMV) since launch:** Night `₹475.08` · Day `₹575.30`
5. **On-time % since launch:** Night `80.31%` (15-min SLA) · Day `66.58%` (10-min SLA)
6. **Contribution margin per order:** Night `₹−21.52` · Day `₹97.17` *(net of 22% refund drag: Night `₹−24.36`, Day `₹94.88`)*
7. **Most negative city per night order:** **Hyderabad** (`₹−52.14/order`)
8. **Night repeat rate (2+ night orders):** `85.72%` (`7,687 / 8,968`)
9. **Refund rate (refunded GMV / GMV):** Night `2.72%` · Day `1.81%`
10. **Duplicate order rows removed:** `3,702` (`1,133` exact + `2,569` cross-system/alias; `3,685` excluding 17 test dupes)
11. **Raw rows with timestamps in UTC:** `102,224` (`legacy_pos`)
12. **Experiment lift (night orders/assigned user):** Free Delivery `0.7467` vs Control `0.6501` · **Lift `+14.85%`** (`p = 1.66×10⁻¹⁰`)

---

## M7. AI Judgment Log
- **Where AI helped:** Rapid schema profiling, spotting the non-exact cross-system duplicate pattern, building the DuckDB/PostgreSQL SQL pipeline, checking statistical significance with Welch t-tests/CIs, and constructing an interactive scenario simulator and dashboard.
- **How we verified it:** Re-ran invariant assertions (`0` orphan refunds, `0` store-city mismatches, `sum(alloc) == 896 × ₹2,300 = ₹20,60,800`, 100% delivery-fee compliance per experiment group), cross-checked Python pandas outputs against SQL logic, and tested sensitivity on refund treatment.
- **Where AI was caught / corrected:**
  1. First-pass `df.drop_duplicates()` caught only **1,133** exact duplicates, missing **2,569** duplicate `order_id`s that differed only in `city` spelling or `source_system` UTC/IST format.
  2. Refund rows initially showed **10,005 "orphans"** until inspecting the `-R` suffix on `order_id`.
  3. Early script error referenced `tenure_days` before splitting experiment cohorts and had a hardcoded rounded Q2 string (`₹3.40 Cr` vs actual `₹3.21 Cr`); replaced with programmatic computation from the dataframe.
