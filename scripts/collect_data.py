#!/usr/bin/env python3
"""
Astrotalk Trust & Conversion Radar — Live Public Data Collector

Collects live public Google Play Store reviews for Astrotalk - Talk to Astrologer
(com.astrotalk) via google-play-scraper with polite rate limiting.

Outputs 100% live local JSON files read directly by the static dashboard:
  - data/playstore.json   (Headline vs recent gap, trend, 5 pain themes, versions, quotes)
  - data/reply_sla.json   (Developer reply rate by star rating & theme, latency, unanswered wallet complaints)
  - data/meta.json        (Generation timestamp, official support references, source badges)

Privacy:
  - All reviewer names are anonymised (never stored in output JSON).
  - Phone numbers, emails, UPI IDs, and long numeric IDs in review text are redacted.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import ssl
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import certifi
from google_play_scraper import Sort, app as gp_app, reviews as gp_reviews

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
ssl._create_default_https_context = lambda: ssl.create_default_context(cafile=certifi.where())

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

APP_ID = "com.astrotalk"

OFFICIAL_SUPPORT = {
    "whatsapp": "+91 92666 82373",
    "email": "contact@astrotalk.com",
    "store_email": "support.store@astrotalk.com",
    "website": "https://astrotalk.com",
    "hq": "India Tower, Sector 125, Noida, UP 201303",
    "play_store_url": f"https://play.google.com/store/apps/details?id={APP_ID}",
}

# ── 5 Astrotalk Conversion & Trust Pain Themes ──────────────────────────────

PAIN_THEMES: dict[str, dict[str, Any]] = {
    "free_chat_stall": {
        "label": "First-Chat Free Trap, Timer Stalling & Forced Recharge",
        "short_label": "First-Chat Trap & Stalling",
        "business_impact": "Kills Free→Paid conversion: users feel baited when 5-min free chat ends before a single real answer.",
        "patterns": [
            r"\bfree\s*(?:chat|call|session|minute|min|talk|trial|offer)\b",
            r"\bfirst\s*(?:chat|call|session|free|time)\b",
            r"\b1st\s*(?:chat|call|free)\b",
            r"\b5\s*min", r"\bfive\s*min", r"\b3\s*min", r"\b2\s*min",
            r"\btime\s*(?:waste|pass|delay|kill|extend|slow|over|up)\b",
            r"\bwaste\s*(?:of)?\s*time\b", r"\bround\s*and\s*round\b",
            r"\bslow\s*(?:reply|typing|response)\b", r"\btyping\s*slow\b",
            r"\brecharge\s*(?:kijiye|karo|krne|first|now|again|bolte|bolta|force|mang)\b",
            r"\bper\s*min(?:ute)?\b", r"\bminute[s]?\s*(?:over|finished|ended|cut|waste)\b",
            r"\bpura\s*baat\b", r"\bdisconnect(?:ed|s|ing)?\b", r"\bcut\s*(?:the)?\s*(?:chat|call)\b",
            r"\bhalf\s*(?:answer|chat|conversation)\b", r"\bincomplete\b",
            r"फ्री\s*चैट", r"रिचार्ज", r"टाइम\s*पास", r"बात\s*पूरी",
        ],
    },
    "wallet_refund": {
        "label": "Wallet Recharge, Uncredited UPI & Refund Disputes",
        "short_label": "Wallet, Billing & Refunds",
        "business_impact": "Severe payment trust erosion & chargebacks; users churn permanently after a single uncredited ₹100–₹500 recharge.",
        "patterns": [
            r"\bwallet\b", r"\brefund(?:s|ed|ing)?\b", r"\bdeduct(?:ed|ion|s)?\b",
            r"\bdebit(?:ed)?\b", r"\bnot\s*credit(?:ed)?\b", r"\buncredited\b",
            r"\bupi\b", r"\bpaytm\b", r"\bphonepe\b", r"\bgpay\b", r"\bpayment\b",
            r"\brecharge(?:d|s|ing)?\b", r"\bamount\b", r"\bbalance\b", r"\bcharged\b",
            r"\bovercharg", r"\bextra\s*charge", r"\bmoney\s*(?:waste|lost|gone|cut|deduct|back|loot|stuck)\b",
            r"\bwaste\s*(?:of)?\s*money\b", r"\bpaisa\b", r"\bpaise\b", r"\brupee[s]?\b",
            r"\b₹\s*\d+", r"\brs\.?\s*\d+", r"\btransaction\b", r"\bfailed\s*payment\b",
            r"\bloot(?:ing|ed|ere|s|ane)?\b", r"\bcheating\b", r"\bfraud\b", r"\bscam\b",
            r"पैसे", r"पैसा", r"रिफंड", r"वॉलेट", r"कट\s*गए", r"पेमेंट", r"लूट",
        ],
    },
    "astro_quality_ai": {
        "label": "AI / Scripted Replies, Generic Answers & Fake Predictions",
        "short_label": "AI / Generic & Fake Quality",
        "business_impact": "Destroys repeat-session LTV & word-of-mouth; loyal users report declining astrologer authenticity.",
        "patterns": [
            r"\bfake\b", r"\bfarji\b", r"\bfarzi\b", r"\bjhuth\b", r"\bjhooth\b",
            r"\bwrong\s*(?:prediction|answer|detail|info|reading|astrologer)\b",
            r"\bnot\s*(?:accurate|true|real|genuine|correct|satisfied|intelligent)\b",
            r"\bprediction[s]?\b", r"\bgeneric\b", r"\bcopy\s*paste\b", r"\bscript(?:ed)?\b",
            r"\bchatgpt\b", r"\bai\b", r"\bbot\b", r"\bautomated\b", r"\brobot\b",
            r"\bgoogle\b", r"\bmanipulat", r"\bguess(?:ing)?\b", r"\bbakwas\b",
            r"\bfaltu\b", r"\buseless\b", r"\bpathetic\b", r"\bworst\s*astrologer\b",
            r"\bno\s*knowledge\b", r"\bnot\s*experienced\b", r"\bunprofessional\b",
            r"\bliar\b", r"\blie[sd]?\b", r"\bhoroscope\b",
            r"फर्जी", r"झूठ", r"बकवास", r"फालतू", r"नकली", r"गलत",
        ],
    },
    "pushy_upsell": {
        "label": "Pushy Puja, Gemstone, AstroMall & Package Upsells",
        "short_label": "Pushy Remedies & Upsells",
        "business_impact": "Creates fear-selling perception; high-intent users distrust remedy recommendations and abandon AstroMall.",
        "patterns": [
            r"\bpuja\b", r"\bpooja\b", r"\bremed(?:y|ies)\b", r"\bupay\b",
            r"\bpackage[s]?\b", r"\bgemstone\b", r"\bstone\b", r"\brudraksha\b",
            r"\bbracelet\b", r"\bnecklace\b", r"\bproduct[s]?\b", r"\bastromall\b",
            r"\bstore\b", r"\border\b", r"\bdeliver(?:y|ed)?\b", r"\bsell(?:ing)?\b",
            r"\bupsell\b", r"\bbuy\b", r"\bshop\b", r"\bfear\b", r"\bscare\b",
            r"\bdosh(?:a)?\b", r"\bmanglik\b", r"\bkaal\s*sarp\b", r"\bblack\s*magic\b",
            r"\bforce(?:d|s|ing)?\s*(?:me|us|to)?\b", r"\basking\s*(?:for)?\s*(?:more)?\s*money\b",
            r"\bexpensive\b", r"\boverpriced\b", r"\btoo\s*costly\b", r"\bhigh\s*rate",
            r"पूजा", r"उपाय", r"रत्न", r"पैकेज", r"महंगा",
        ],
    },
    "availability_tech": {
        "label": "Emergency Chat Mismatch, Wait Times, Support & App Bugs",
        "short_label": "Availability, Support & Bugs",
        "business_impact": "Direct drop-off at peak intent: paid users hit offline astrologers, stuck queues, or zero support escalation.",
        "patterns": [
            r"\bemergency\s*(?:chat|call)\b", r"\bnot\s*available\b", r"\bunavailable\b",
            r"\boffline\b", r"\bbusy\b", r"\bwait(?:ing)?\s*(?:time|list|long|too|queue)\b",
            r"\bqueue\b", r"\bcustomer\s*(?:care|support|service)\b", r"\bsupport\b",
            r"\bno\s*(?:response|reply|help)\b", r"\bcrash(?:es|ed|ing)?\b",
            r"\bhang(?:s|ing)?\b", r"\bfreez(?:e|es|ing)\b", r"\bstuck\b",
            r"\bloading\b", r"\bbug[s]?\b", r"\bglitch(?:es)?\b", r"\berror\b",
            r"\blogin\b", r"\botp\b", r"\bnot\s*(?:open|work)(?:ing)?\b",
            r"\bcall\s*(?:not|drop|fail|disconnect)\b", r"\bnetwork\b", r"\bserver\b",
            r"\bupdate\b", r"\bnotification[s]?\b", r"\bspam\b", r"\bdelete\s*account\b",
            r"सपोर्ट", r"कस्टमर\s*केयर", r"क्रैश", r"इंतजार", r"कॉल\s*नहीं",
        ],
    },
}

# ── Redaction & Anonymisation ───────────────────────────────────────────────

PHONE_RE = re.compile(r"(?:\+?91[\s\-]?)?[6-9]\d{9}\b|\b0\d{2,4}[\s\-]?\d{6,8}\b")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
UPI_RE = re.compile(r"\b[A-Za-z0-9._-]{3,}@(?:ok\w+|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici)\b", re.I)
LONG_ID_RE = re.compile(r"\b\d{8,}\b")


def anonymize_handle(prefix: str, raw_seed: str) -> str:
    digest = hashlib.sha256(raw_seed.encode("utf-8", errors="ignore")).hexdigest()[:6].upper()
    return f"{prefix} #{digest}"


def redact_text(text: str) -> str:
    if not text:
        return ""
    cleaned = UPI_RE.sub("[UPI REDACTED]", text)
    cleaned = EMAIL_RE.sub("[EMAIL REDACTED]", cleaned)
    cleaned = PHONE_RE.sub("[PHONE REDACTED]", cleaned)
    cleaned = LONG_ID_RE.sub("[ID REDACTED]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def classify_themes(text: str) -> list[str]:
    if not text:
        return []
    low = text.lower()
    matched = []
    for key, cfg in PAIN_THEMES.items():
        for pat in cfg["patterns"]:
            if re.search(pat, low, flags=re.IGNORECASE):
                matched.append(key)
                break
    return matched


# ── Live Play Store Collection & Analysis ───────────────────────────────────

def collect_astrotalk(max_reviews: int = 1200) -> tuple[dict[str, Any], dict[str, Any]]:
    print(f"[Play Store] Fetching app metadata for {APP_ID}...")
    app_info = gp_app(APP_ID, lang="en", country="in")

    all_reviews: list[dict[str, Any]] = []
    token = None
    batch_size = 200

    print(f"[Play Store] Fetching up to {max_reviews} newest reviews...")
    while len(all_reviews) < max_reviews:
        remaining = min(batch_size, max_reviews - len(all_reviews))
        batch, token = gp_reviews(
            APP_ID,
            lang="en",
            country="in",
            sort=Sort.NEWEST,
            count=remaining,
            continuation_token=token,
        )
        if not batch:
            break
        all_reviews.extend(batch)
        print(f"  collected {len(all_reviews)} reviews...")
        if not token:
            break
        time.sleep(0.35)

    total = len(all_reviews)
    star_counts = Counter(int(r.get("score") or 0) for r in all_reviews)
    avg_sample_rating = round(
        sum(int(r.get("score") or 0) for r in all_reviews) / total, 2
    ) if total else 0.0

    one_star_count = star_counts.get(1, 0)
    low_star_count = star_counts.get(1, 0) + star_counts.get(2, 0)
    one_star_share = round((one_star_count / total) * 100, 1) if total else 0.0
    low_star_share = round((low_star_count / total) * 100, 1) if total else 0.0

    # Determine date span & best trend granularity
    dates = [r["at"] for r in all_reviews if isinstance(r.get("at"), datetime)]
    min_dt = min(dates).strftime("%Y-%m-%d") if dates else "Unknown"
    max_dt = max(dates).strftime("%Y-%m-%d") if dates else "Unknown"

    distinct_months = {d.strftime("%Y-%m") for d in dates}
    distinct_weeks = {f"{d.isocalendar()[0]}-W{d.isocalendar()[1]:02d}" for d in dates}

    if len(distinct_months) >= 4:
        granularity = "Monthly"
        bucket_fn = lambda d: d.strftime("%Y-%m")
        max_buckets = 12
    elif len(distinct_weeks) >= 5:
        granularity = "Weekly"
        bucket_fn = lambda d: f"{d.isocalendar()[0]}-W{d.isocalendar()[1]:02d}"
        max_buckets = 12
    else:
        granularity = "Daily"
        bucket_fn = lambda d: d.strftime("%b %d")
        max_buckets = 14

    bucket_scores: dict[str, list[int]] = defaultdict(list)
    bucket_sort_key: dict[str, str] = {}
    bucket_versions: dict[str, Counter] = defaultdict(Counter)
    version_scores: dict[str, list[int]] = defaultdict(list)

    theme_counts_low: Counter = Counter()
    theme_counts_1star: Counter = Counter()
    theme_replied_low: Counter = Counter()
    theme_quotes: dict[str, list[dict[str, Any]]] = defaultdict(list)
    quote_pool: list[dict[str, Any]] = []

    # Reply-SLA tracking
    star_replied: Counter = Counter()
    reply_latencies_all: list[float] = []
    reply_latencies_low: list[float] = []
    reply_latencies_high: list[float] = []
    unanswered_wallet_quotes: list[dict[str, Any]] = []
    sample_positive_replies: list[dict[str, Any]] = []

    for idx, r in enumerate(all_reviews):
        score = int(r.get("score") or 0)
        at = r.get("at")
        dt_str = at.strftime("%Y-%m-%d") if isinstance(at, datetime) else ""
        version = (r.get("reviewCreatedVersion") or r.get("appVersion") or "").strip() or "Unknown"
        raw_text = (r.get("content") or "").strip()
        redacted = redact_text(raw_text)
        thumbs = int(r.get("thumbsUpCount") or 0)

        reply_content = (r.get("replyContent") or "").strip()
        replied = bool(reply_content)
        replied_at = r.get("repliedAt")
        latency_hrs = None
        if replied and isinstance(replied_at, datetime) and isinstance(at, datetime):
            diff_hrs = (replied_at - at).total_seconds() / 3600.0
            if diff_hrs >= 0:
                latency_hrs = round(diff_hrs, 1)
                reply_latencies_all.append(latency_hrs)
                if score <= 2:
                    reply_latencies_low.append(latency_hrs)
                elif score >= 4:
                    reply_latencies_high.append(latency_hrs)

        if replied:
            star_replied[score] += 1
            if score >= 4 and len(sample_positive_replies) < 4 and len(redacted) >= 20:
                sample_positive_replies.append({
                    "author": anonymize_handle("User", f"{r.get('reviewId', idx)}-{dt_str}"),
                    "rating": score,
                    "date": dt_str,
                    "user_text": redacted[:160] + ("…" if len(redacted) > 160 else ""),
                    "reply_text": redact_text(reply_content)[:200] + ("…" if len(reply_content) > 200 else ""),
                    "latency_hrs": latency_hrs,
                })

        if isinstance(at, datetime):
            b_label = bucket_fn(at)
            bucket_scores[b_label].append(score)
            # Keep earliest ISO date for chronological sorting
            iso_k = at.strftime("%Y-%m-%d")
            if b_label not in bucket_sort_key or iso_k < bucket_sort_key[b_label]:
                bucket_sort_key[b_label] = iso_k
            if version != "Unknown":
                bucket_versions[b_label][version] += 1

        if version != "Unknown":
            version_scores[version].append(score)

        themes = classify_themes(redacted)
        if score <= 2:
            for t in themes:
                theme_counts_low[t] += 1
                if score == 1:
                    theme_counts_1star[t] += 1
                if replied:
                    theme_replied_low[t] += 1

            if len(redacted) >= 22:
                handle = anonymize_handle("User", f"{r.get('reviewId', idx)}-{dt_str}")
                item = {
                    "id": f"AT-{idx+1:04d}",
                    "author": handle,
                    "rating": score,
                    "date": dt_str,
                    "version": version,
                    "thumbs_up": thumbs,
                    "replied": replied,
                    "reply_latency_hrs": latency_hrs,
                    "themes": themes if themes else ["other"],
                    "text": redacted[:380] + ("…" if len(redacted) > 380 else ""),
                }
                quote_pool.append(item)
                for t in themes:
                    theme_quotes[t].append(item)
                if not replied and "wallet_refund" in themes and len(redacted) >= 35:
                    unanswered_wallet_quotes.append(item)

    # Chronological trend series
    sorted_buckets = sorted(bucket_scores.keys(), key=lambda k: bucket_sort_key[k])[-max_buckets:]
    trend_series = []
    for b in sorted_buckets:
        scores = bucket_scores[b]
        top_ver = bucket_versions[b].most_common(1)[0][0] if bucket_versions[b] else "Unknown"
        trend_series.append({
            "period": b,
            "avg_rating": round(sum(scores) / len(scores), 2),
            "count": len(scores),
            "one_star_pct": round(sum(1 for s in scores if s == 1) / len(scores) * 100, 1),
            "dominant_version": top_ver,
        })

    # Version stats (versions with >= 10 reviews)
    version_stats = []
    for ver, scores in version_scores.items():
        if len(scores) >= 10:
            version_stats.append({
                "version": ver,
                "count": len(scores),
                "avg_rating": round(sum(scores) / len(scores), 2),
                "one_star_pct": round(sum(1 for s in scores if s == 1) / len(scores) * 100, 1),
            })
    version_stats.sort(key=lambda x: x["count"], reverse=True)

    # Sort quote pools
    quote_pool.sort(key=lambda x: (x["thumbs_up"], len(x["text"]), x["date"]), reverse=True)
    featured_quotes = quote_pool[:140]

    unanswered_wallet_quotes.sort(key=lambda x: (x["date"], x["thumbs_up"], len(x["text"])), reverse=True)

    # Theme breakdown
    theme_breakdown = []
    for key, cfg in PAIN_THEMES.items():
        cnt_low = theme_counts_low.get(key, 0)
        cnt_1 = theme_counts_1star.get(key, 0)
        rep_low = theme_replied_low.get(key, 0)
        unans_low = cnt_low - rep_low
        pct_of_low = round((cnt_low / low_star_count) * 100, 1) if low_star_count else 0.0
        reply_rate_theme = round((rep_low / cnt_low) * 100, 1) if cnt_low else 0.0
        top_q = sorted(
            theme_quotes.get(key, []),
            key=lambda x: (x["thumbs_up"], len(x["text"]), x["date"]),
            reverse=True,
        )[:4]
        theme_breakdown.append({
            "key": key,
            "label": cfg["label"],
            "short_label": cfg["short_label"],
            "business_impact": cfg["business_impact"],
            "low_star_mentions": cnt_low,
            "one_star_mentions": cnt_1,
            "replied_low_star": rep_low,
            "unanswered_low_star": unans_low,
            "reply_rate_pct": reply_rate_theme,
            "pct_of_low_star": pct_of_low,
            "top_quotes": top_q,
        })
    theme_breakdown.sort(key=lambda x: x["low_star_mentions"], reverse=True)

    # Reply SLA summary
    total_replied = sum(star_replied.values())
    low_replied = star_replied.get(1, 0) + star_replied.get(2, 0)
    high_count = star_counts.get(4, 0) + star_counts.get(5, 0)
    high_replied = star_replied.get(4, 0) + star_replied.get(5, 0)

    def median_val(vals: list[float]) -> float | None:
        if not vals:
            return None
        s = sorted(vals)
        mid = len(s) // 2
        return round(s[mid], 1) if len(s) % 2 else round((s[mid - 1] + s[mid]) / 2, 1)

    reply_by_star = []
    for s in range(1, 6):
        c = star_counts.get(s, 0)
        rep = star_replied.get(s, 0)
        reply_by_star.append({
            "star": s,
            "total": c,
            "replied": rep,
            "unanswered": c - rep,
            "reply_rate_pct": round((rep / c) * 100, 1) if c else 0.0,
        })

    playstore_data = {
        "data_source": "live",
        "app_id": APP_ID,
        "app_title": app_info.get("title") or "Astrotalk - Talk to Astrologer",
        "developer": app_info.get("developer") or "Astrotalk (CodeYeti Software Solutions)",
        "store_score": round(float(app_info.get("score") or 0), 2),
        "store_ratings_total": int(app_info.get("ratings") or 0),
        "store_reviews_total": int(app_info.get("reviews") or 0),
        "installs": app_info.get("installs") or "100,000,000+",
        "current_version": app_info.get("version") or "Latest",
        "sample_size": total,
        "date_range": {"from": min_dt, "to": max_dt},
        "sample_avg_rating": avg_sample_rating,
        "one_star_count": one_star_count,
        "one_star_share_pct": one_star_share,
        "low_star_count": low_star_count,
        "low_star_share_pct": low_star_share,
        "star_distribution": {str(i): star_counts.get(i, 0) for i in range(1, 6)},
        "trend_granularity": granularity,
        "trend_series": trend_series,
        "version_stats": version_stats[:10],
        "themes": theme_breakdown,
        "quotes": featured_quotes,
    }

    reply_sla_data = {
        "data_source": "live",
        "sample_size": total,
        "total_replied": total_replied,
        "overall_reply_rate_pct": round((total_replied / total) * 100, 1) if total else 0.0,
        "low_star_total": low_star_count,
        "low_star_replied": low_replied,
        "low_star_unanswered": low_star_count - low_replied,
        "low_star_reply_rate_pct": round((low_replied / low_star_count) * 100, 1) if low_star_count else 0.0,
        "high_star_total": high_count,
        "high_star_replied": high_replied,
        "high_star_reply_rate_pct": round((high_replied / high_count) * 100, 1) if high_count else 0.0,
        "median_reply_hrs_all": median_val(reply_latencies_all),
        "median_reply_hrs_low": median_val(reply_latencies_low),
        "median_reply_hrs_high": median_val(reply_latencies_high),
        "reply_by_star": reply_by_star,
        "theme_sla": [
            {
                "key": t["key"],
                "short_label": t["short_label"],
                "label": t["label"],
                "low_star_mentions": t["low_star_mentions"],
                "replied_low_star": t["replied_low_star"],
                "unanswered_low_star": t["unanswered_low_star"],
                "reply_rate_pct": t["reply_rate_pct"],
            }
            for t in theme_breakdown
        ],
        "unanswered_wallet_complaints": unanswered_wallet_quotes[:15],
        "sample_positive_replies": sample_positive_replies,
    }

    return playstore_data, reply_sla_data


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect live Astrotalk Play Store reviews & Reply-SLA audit.")
    parser.add_argument("--max-reviews", type=int, default=1200, help="Max Play Store reviews to pull.")
    args = parser.parse_args()

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    playstore, reply_sla = collect_astrotalk(max_reviews=args.max_reviews)

    meta = {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "prepared_by": "Lakshay Papneja",
        "target_company": "Astrotalk (Astrotalk Services Pvt. Ltd.)",
        "official_support": OFFICIAL_SUPPORT,
        "data_source": "live",
    }

    (DATA_DIR / "playstore.json").write_text(json.dumps(playstore, indent=2, ensure_ascii=False))
    (DATA_DIR / "reply_sla.json").write_text(json.dumps(reply_sla, indent=2, ensure_ascii=False))
    (DATA_DIR / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False))

    print("\n[Done] Generated 100% Live Data:")
    print(
        f"  - {DATA_DIR / 'playstore.json'} "
        f"({playstore['sample_size']} reviews, {playstore['date_range']['from']} → {playstore['date_range']['to']}, "
        f"avg {playstore['sample_avg_rating']}★ vs {playstore['store_score']}★ store, 1★={playstore['one_star_share_pct']}%)"
    )
    print(
        f"  - {DATA_DIR / 'reply_sla.json'} "
        f"(overall reply={reply_sla['overall_reply_rate_pct']}%, "
        f"1-2★ reply={reply_sla['low_star_reply_rate_pct']}% [{reply_sla['low_star_replied']}/{reply_sla['low_star_total']}], "
        f"4-5★ reply={reply_sla['high_star_reply_rate_pct']}%)"
    )
    print(f"  - {DATA_DIR / 'meta.json'}")


if __name__ == "__main__":
    main()
