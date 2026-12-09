# Astrotalk CX Risk Radar (Auditable Google Play Audit)

A static, single-page audit dashboard built strictly from **1,200 verbatim public Google Play Store reviews** for **`com.astrotalk`** (*Astrotalk - Talk to Astrologer*). Every number on the page is clickable and opens the exact verbatim reviews from `data/reviews.json` behind it.

## Audit Provenance

- **Source:** Google Play Store (`com.astrotalk`)
- **Reviews Pull Timestamp:** `2026-12-09 12:19:09 UTC`
- **Play Store Listing Re-Read:** `2026-12-09 12:37:49 UTC` (`4.6★` · `1.77M reviews` displayed on listing; exact metadata: `4.63★`, `1,770,927` ratings, `285,732` written reviews)
- **Real Count Scraped:** `1,200` unique verbatim reviews (`2026-11-18` → `2026-12-08`) — saved raw to [`data/reviews.json`](data/reviews.json) before any processing
- **Zero Synthetic Reviews:** Every quote displayed is a verbatim row from `data/reviews.json` with its exact date, star rating, review ID, app version, and developer reply (if present)
- **Prepared by:** Lakshay Papneja *(independent public-data analysis; not affiliated with or endorsed by Astrotalk)*

## Recomputed Numbers (Verified Against `data/reviews.json`)

- **Play Store Listing Headline (re-read `2026-12-09 12:37:49 UTC`):** `4.6★` · `1.77M reviews` shown on listing (`4.63★` exact, `1,770,927` total ratings, `285,732` written reviews)
- **Scraped Set Average *(Calculated)*:** `3.99★` (`4,790 / 1,200`), gap `-0.64★` *(Calculated)*
- **1★ Share *(Calculated)*:** `266 of 1,200 (22.2%)`
- **1★–2★ Set *(Calculated)*:** `280 of 1,200 (23.3%)`
- **Public Developer Reply Rate *(Calculated)*:**
  - Overall: `122 of 1,200 (10.2%)` — median reply time `17.6 hrs` *(computed from `n = 122` real reply timestamps)*
  - `1★`: `0 of 266 (0.0%)` | `2★`: `0 of 14 (0.0%)` | `3★`: `0 of 18 (0.0%)` | `4★`: `0 of 68 (0.0%)`
  - Combined `1★–2★`: `0 of 280 (0.0%)` *(60 of these were additionally checked by hand; none has a reply)*
  - `5★`: **`122 of 834 (14.6%)`** — median reply time `17.6 hrs` (`n = 122`):
    - **Pinned / featured at top of Play Store listing (`MOST_RELEVANT` top 20):** `8 of 122` replied (`8 of 8` pinned 5★ in this set)
    - **Non-pinned chronological 5★:** `114 of 826 (13.8%)` (`5 of 122` appear in the first 20 newest rows; `117` further down the 21-day feed)
- **Keyword-Rule Theme Counts *(Calculated over `280` 1★–2★ reviews; one review may match multiple rules)*:**
  - **Wallet, Recharge, UPI & Refund Keywords:** `82 mentions of 280 1★–2★ reviews (29.3%)`
  - **AI, Generic, Scripted & Fake-Prediction Keywords:** `77 mentions of 280 1★–2★ reviews (27.5%)`
  - **First-Chat Free, Timer & Forced-Recharge Keywords:** `22 mentions of 280 1★–2★ reviews (7.9%)`
  - **Puja, Gemstone, AstroMall & Package-Upsell Keywords:** `14 mentions of 280 1★–2★ reviews (5.0%)`
  - **Unavailable/Emergency Chat, Wait-Time, Support & Bug Keywords:** `9 mentions of 280 1★–2★ reviews (3.2%)`
- **Version Table Integrity:** Sums to exactly `1,200 of 1,200 (100.0%)`, including an explicit `Unattributed` row for reviews where Play Store omits a version.
- **Prototypes (Tab 3):** Both UI prototypes are explicitly marked as **Click-Through Demos with Illustrative Sample Data** (not connected to live bots, live Panchang feeds, or live astrologer counts).

## Ready-to-Paste Email Paragraph

> I pulled Astrotalk’s 1,200 newest public Google Play reviews (`com.astrotalk`, pulled Dec 9, 2026) and built a clickable audit where every number opens the exact verbatim reviews behind it: https://lakshaypapneja.github.io/astrotalk-cx-risk-radar/. While the Play Store listing displays 4.6★ across 1.77M reviews (4.63★ exact; 285,732 written reviews, read Dec 9, 2026), the latest 1,200 reviews average 3.99★ (−0.64★) with 266 of 1,200 (22.2%) being 1★; more notably, Astrotalk replied to 122 of 834 five-star reviews (14.6%, median 17.6 hrs — 8 of those 122 are pinned/featured at the top of the listing and 114 of 826 [13.8%] are non-pinned chronological 5★ reviews) but 0 of 280 one- and two-star reviews (0.0%, including 82 matching wallet, recharge, UPI, and refund keywords).

## Refresh Live Data & Run Locally

```bash
cd astrotalk-cx-risk-radar
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Scrape raw verbatim data/reviews.json and recompute data/summary.json
python scripts/collect_data.py --max-reviews 1200

# Serve locally
python3 -m http.server 8080
```
