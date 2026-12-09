# Astrotalk Trust & Conversion Radar

A static, mobile-friendly, single-page executive dashboard built from **100% live public Google Play data** for **Astrotalk (Astrotalk Services Pvt. Ltd.)** — prepared as a cold-outreach demo for the Founder's Office / Product & Retention leadership team.

- **Prepared by:** Lakshay Papneja
- **Affiliation notice:** Independent public-data analysis. Not affiliated with, sponsored by, or endorsed by Astrotalk.
- **Stack:** Plain HTML, CSS, and vanilla JavaScript with Chart.js — zero backend, reads 100% live local JSON from `data/`.
- **Verified official support referenced:** `+91 92666 82373` (WhatsApp), `contact@astrotalk.com`, and `com.astrotalk` on Google Play.

## Tabs Included

1. **App Friction & Conversion Leakage (100% Live Play Store Data):** 1,200 newest public Google Play reviews for `com.astrotalk`, headline (4.63★) vs. recent rating gap, daily rating & 1★ surge trend with version markers, 5 conversion & trust pain themes, version release impact table, and searchable/filterable anonymised 1★–2★ quotes.
2. **Public Reply-SLA & Astrologer Radar (100% Live):** Live developer reply rate broken down 1★–5★ (exposing the 0% reply rate on 1★–2★ vs. 14.2% on 5★), unanswered wallet/UPI/refund complaints spotlight, and a Phase 2 **Astrologer Quality & Churn-Risk Radar** pitch.
3. **Top 5 Quick Fixes + 2 Clickable Prototypes (The Cure):** 5 prioritized 30-day fixes plus:
   - **Prototype A (Retention):** *1-Tap Wallet & Disconnected-Session Instant Credit Bot*
   - **Prototype B (SEO Growth Hook):** *City-Wise Daily Panchang & Horoscope Lead Engine → ₹1/min First-Chat CTA*

## Run Locally

```bash
cd astrotalk-cx-risk-radar
python3 -m http.server 8080
# Open http://localhost:8080
```

Click **Download PDF Summary** in the header to export a clean, multi-section executive PDF via print-to-PDF.

## Refresh Live Data (Python Collector)

```bash
cd astrotalk-cx-risk-radar
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python scripts/collect_data.py --max-reviews 1200
```

All reviewer handles are anonymised (`User #XXXXXX`) and phone numbers, emails, UPI IDs, and long numeric IDs are automatically redacted.

## Deploy to Vercel or Netlify

```bash
# Vercel
cd astrotalk-cx-risk-radar
npx vercel --prod

# Netlify
npx netlify deploy --prod --dir=.
```
