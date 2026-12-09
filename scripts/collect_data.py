#!/usr/bin/env python3
"""
Astrotalk CX Risk Radar — Auditable Live Play Store Collector

1. Scrapes up to 1,200 newest public Google Play reviews for com.astrotalk.
2. Saves the RAW verbatim scrape to data/reviews.json BEFORE any processing.
   - Captures: review_id, score, date, at_iso, text (verbatim), app_version,
     has_reply, reply_date, replied_at_iso, reply_text (verbatim), thumbs_up.
   - Zero synthetic, templated, or padded rows.
3. Recomputes all summary metrics strictly from data/reviews.json into
   data/summary.json with explicit denominators, literal keyword-rule theme
   names, exact reply rates by star band, real median reply latency, and a
   version table that sums to 100% of captured reviews (including Unattributed).
"""

from __future__ import annotations

import argparse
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
SOURCE_LABEL = f"Google Play Store ({APP_ID})"

OFFICIAL_SUPPORT = {
    "whatsapp": "+91 92666 82373",
    "email": "contact@astrotalk.com",
    "store_email": "support.store@astrotalk.com",
    "website": "https://astrotalk.com",
    "play_store_url": f"https://play.google.com/store/apps/details?id={APP_ID}",
}

# ── Literal Keyword-Rule Theme Definitions ──────────────────────────────────
# Each theme is named strictly for what its regex/keyword rule matches.

THEME_RULES: dict[str, dict[str, Any]] = {
    "wallet_billing_refund": {
        "name": "Wallet, Recharge, UPI & Refund Keywords",
        "short_name": "Wallet, Recharge & Refund Keywords",
        "rule_summary": "Matches: wallet, refund, deduct/debit, not credited, UPI/Paytm/PhonePe/GPay, payment, recharge, money/paisa/rupee/₹, transaction, loot/fraud/scam",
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
    "ai_generic_fake": {
        "name": "AI, Generic, Scripted & Fake-Prediction Keywords",
        "short_name": "AI, Generic & Fake Keywords",
        "rule_summary": "Matches: AI, ChatGPT, bot, automated, generic, copy paste, scripted, fake/farji/jhuth, wrong prediction, not accurate/genuine, bakwas/faltu",
        "patterns": [
            r"\bfake\b", r"\bfarji\b", r"\bfarzi\b", r"\bjhuth\b", r"\bjhooth\b",
            r"\bwrong\s*(?:prediction|answer|detail|info|reading|astrologer)\b",
            r"\bnot\s*(?:accurate|true|real|genuine|correct|satisfied|intelligent)\b",
            r"\bprediction[s]?\b", r"\bgeneric\b", r"\bcopy\s*paste\b", r"\bscript(?:ed)?\b",
            r"\bchatgpt\b", r"\bai\b", r"\bbot\b", r"\bautomated\b", r"\brobot\b",
            r"\bmanipulat", r"\bguess(?:ing)?\b", r"\bbakwas\b",
            r"\bfaltu\b", r"\buseless\b", r"\bpathetic\b", r"\bworst\s*astrologer\b",
            r"\bno\s*knowledge\b", r"\bnot\s*experienced\b", r"\bunprofessional\b",
            r"\bliar\b", r"\blie[sd]?\b",
            r"फर्जी", r"झूठ", r"बकवास", r"फालतू", r"नकली", r"गलत",
        ],
    },
    "free_chat_timer": {
        "name": "First-Chat Free, Timer & Forced-Recharge Keywords",
        "short_name": "First-Chat Free & Timer Keywords",
        "rule_summary": "Matches: free chat/call/trial, first/1st chat, 2/3/5 min, waste of time, slow reply/typing, round and round, recharge kijiye/force, per minute, disconnected/incomplete",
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
    "remedy_package_upsell": {
        "name": "Puja, Gemstone, AstroMall & Package-Upsell Keywords",
        "short_name": "Puja, Gemstone & Upsell Keywords",
        "rule_summary": "Matches: puja/pooja, remedy/upay, package, gemstone/stone, rudraksha, bracelet, AstroMall/store, sell/upsell, fear/scare, dosh/manglik/kaal sarp, expensive/overpriced",
        "patterns": [
            r"\bpuja\b", r"\bpooja\b", r"\bremed(?:y|ies)\b", r"\bupay\b",
            r"\bpackage[s]?\b", r"\bgemstone\b", r"\bstone\b", r"\brudraksha\b",
            r"\bbracelet\b", r"\bnecklace\b", r"\bproduct[s]?\b", r"\bastromall\b",
            r"\bstore\b", r"\border\b", r"\bdeliver(?:y|ed)?\b", r"\bsell(?:ing)?\b",
            r"\bupsell\b", r"\bbuy\b", r"\bshop\b", r"\bfear\b", r"\bscare\b",
            r"\bdosh(?:a)?\b", r"\bmanglik\b", r"\bkaal\s*sarp\b", r"\bblack\s*magic\b",
            r"\basking\s*(?:for)?\s*(?:more)?\s*money\b",
            r"\bexpensive\b", r"\boverpriced\b", r"\btoo\s*costly\b", r"\bhigh\s*rate",
            r"पूजा", r"उपाय", r"रत्न", r"पैकेज", r"महंगा",
        ],
    },
    "availability_support_bugs": {
        "name": "Unavailable/Emergency Chat, Wait-Time, Support & Bug Keywords",
        "short_name": "Availability, Support & Bug Keywords",
        "rule_summary": "Matches: emergency chat/call, not available/unavailable/offline/busy, wait/queue, customer care/support, no response/reply, crash/hang/freeze/stuck/bug/error/OTP/login, spam/delete account",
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


def classify_themes(text: str) -> list[str]:
    if not text:
        return []
    low = text.lower()
    matched = []
    for key, cfg in THEME_RULES.items():
        for pat in cfg["patterns"]:
            if re.search(pat, low, flags=re.IGNORECASE):
                matched.append(key)
                break
    return matched


def median_val(vals: list[float]) -> float | None:
    if not vals:
        return None
    s = sorted(vals)
    mid = len(s) // 2
    return round(s[mid], 1) if len(s) % 2 else round((s[mid - 1] + s[mid]) / 2, 1)


def scrape_raw(max_reviews: int = 1200) -> dict[str, Any]:
    """Step 1: Scrape raw metadata + verbatim reviews and save BEFORE processing."""
    pull_now_utc = datetime.now(timezone.utc)
    pull_ts_utc = pull_now_utc.strftime("%Y-%m-%d %H:%M:%S UTC")
    read_date = pull_now_utc.strftime("%Y-%m-%d")

    print(f"[Scrape] Fetching Play Store metadata for {APP_ID}...")
    app_info = gp_app(APP_ID, lang="en", country="in")

    raw_batch: list[dict[str, Any]] = []
    token = None
    batch_size = 200
    seen_ids: set[str] = set()

    print(f"[Scrape] Fetching up to {max_reviews} newest reviews...")
    while len(raw_batch) < max_reviews:
        remaining = min(batch_size, max_reviews - len(raw_batch))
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
        for r in batch:
            rid = str(r.get("reviewId") or "")
            if rid and rid in seen_ids:
                continue
            if rid:
                seen_ids.add(rid)
            raw_batch.append(r)
        print(f"  captured {len(raw_batch)} unique reviews...")
        if not token:
            break
        time.sleep(0.35)

    # Preserve exact verbatim fields for every scraped review
    reviews_out: list[dict[str, Any]] = []
    for r in raw_batch:
        at = r.get("at")
        replied_at = r.get("repliedAt")
        reply_text = r.get("replyContent")
        has_reply = bool(reply_text and str(reply_text).strip())
        ver = (r.get("reviewCreatedVersion") or r.get("appVersion") or "").strip() or None

        latency_hrs = None
        if has_reply and isinstance(replied_at, datetime) and isinstance(at, datetime):
            diff = (replied_at - at).total_seconds() / 3600.0
            if diff >= 0:
                latency_hrs = round(diff, 2)

        reviews_out.append({
            "review_id": str(r.get("reviewId") or ""),
            "score": int(r.get("score") or 0),
            "date": at.strftime("%Y-%m-%d") if isinstance(at, datetime) else None,
            "at_iso": at.isoformat() if isinstance(at, datetime) else None,
            "text": r.get("content") if r.get("content") is not None else "",
            "app_version": ver,
            "has_reply": has_reply,
            "reply_date": replied_at.strftime("%Y-%m-%d") if (has_reply and isinstance(replied_at, datetime)) else None,
            "replied_at_iso": replied_at.isoformat() if (has_reply and isinstance(replied_at, datetime)) else None,
            "reply_text": reply_text if has_reply else None,
            "reply_latency_hrs": latency_hrs,
            "thumbs_up": int(r.get("thumbsUpCount") or 0),
        })

    raw_payload = {
        "source": SOURCE_LABEL,
        "app_id": APP_ID,
        "pull_timestamp_utc": pull_ts_utc,
        "store_read_date": read_date,
        "requested_count": max_reviews,
        "captured_count": len(reviews_out),
        "store_metadata": {
            "title": app_info.get("title") or "Astrotalk - Talk to Astrologer",
            "developer": app_info.get("developer") or "Astrology & Horoscope",
            "score": round(float(app_info.get("score") or 0), 2),
            "score_exact": float(app_info.get("score") or 0),
            "ratings_total": int(app_info.get("ratings") or 0),
            "reviews_total": int(app_info.get("reviews") or 0),
            "installs": app_info.get("installs") or "100,000,000+",
            "current_version": app_info.get("version") or "Unknown",
        },
        "reviews": reviews_out,
    }
    return raw_payload


def compute_summary(raw: dict[str, Any]) -> dict[str, Any]:
    """Step 2: Recompute every metric strictly from data/reviews.json."""
    reviews = raw["reviews"]
    total = len(reviews)
    store = raw["store_metadata"]

    # Tag themes on each review (in memory; also returned in review_themes map)
    theme_map: dict[str, list[str]] = {}
    for r in reviews:
        theme_map[r["review_id"]] = classify_themes(r["text"])

    score_sum = sum(r["score"] for r in reviews)
    sample_avg = round(score_sum / total, 2) if total else 0.0
    gap_to_headline = round(sample_avg - store["score"], 2)

    star_counts = Counter(r["score"] for r in reviews)
    star_replied = Counter(r["score"] for r in reviews if r["has_reply"])

    one_star_count = star_counts.get(1, 0)
    two_star_count = star_counts.get(2, 0)
    low_star_count = one_star_count + two_star_count
    high_star_count = star_counts.get(4, 0) + star_counts.get(5, 0)

    one_star_share_pct = round((one_star_count / total) * 100, 1) if total else 0.0
    low_star_share_pct = round((low_star_count / total) * 100, 1) if total else 0.0

    # Date span
    valid_dates = sorted(r["date"] for r in reviews if r["date"])
    date_from = valid_dates[0] if valid_dates else "Unknown"
    date_to = valid_dates[-1] if valid_dates else "Unknown"

    # Daily trend (last 14 active days or all days in span)
    by_day: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in reviews:
        if r["date"]:
            by_day[r["date"]].append(r)

    trend_series = []
    for d in sorted(by_day.keys())[-14:]:
        items = by_day[d]
        vers = Counter(i["app_version"] for i in items if i["app_version"])
        dom_ver = vers.most_common(1)[0][0] if vers else "Unattributed"
        one_c = sum(1 for i in items if i["score"] == 1)
        trend_series.append({
            "date": d,
            "count": len(items),
            "avg_rating": round(sum(i["score"] for i in items) / len(items), 2),
            "one_star_count": one_c,
            "one_star_pct": round((one_c / len(items)) * 100, 1),
            "dominant_version": dom_ver,
        })

    # Reply-SLA by star band
    reply_by_star = []
    for s in range(1, 6):
        c = star_counts.get(s, 0)
        rep = star_replied.get(s, 0)
        lats = [r["reply_latency_hrs"] for r in reviews if r["score"] == s and r["reply_latency_hrs"] is not None]
        reply_by_star.append({
            "star": s,
            "total": c,
            "replied": rep,
            "unanswered": c - rep,
            "reply_rate_pct": round((rep / c) * 100, 1) if c else 0.0,
            "median_reply_hrs": median_val(lats),
            "latency_sample_n": len(lats),
        })

    total_replied = sum(star_replied.values())
    low_replied = star_replied.get(1, 0) + star_replied.get(2, 0)
    high_replied = star_replied.get(4, 0) + star_replied.get(5, 0)

    all_lats = [r["reply_latency_hrs"] for r in reviews if r["reply_latency_hrs"] is not None]
    low_lats = [r["reply_latency_hrs"] for r in reviews if r["score"] <= 2 and r["reply_latency_hrs"] is not None]
    high_lats = [r["reply_latency_hrs"] for r in reviews if r["score"] >= 4 and r["reply_latency_hrs"] is not None]

    # Theme counts over 1★–2★ reviews AND over all reviews (both denominators explicit!)
    low_reviews = [r for r in reviews if r["score"] <= 2]
    themes_out = []
    for key, cfg in THEME_RULES.items():
        low_matches = [r for r in low_reviews if key in theme_map[r["review_id"]]]
        all_matches = [r for r in reviews if key in theme_map[r["review_id"]]]
        one_star_matches = [r for r in low_matches if r["score"] == 1]
        replied_low = sum(1 for r in low_matches if r["has_reply"])
        themes_out.append({
            "key": key,
            "name": cfg["name"],
            "short_name": cfg["short_name"],
            "rule_summary": cfg["rule_summary"],
            "low_star_mentions": len(low_matches),
            "low_star_denominator": low_star_count,
            "pct_of_low_star": round((len(low_matches) / low_star_count) * 100, 1) if low_star_count else 0.0,
            "one_star_mentions": len(one_star_matches),
            "all_reviews_mentions": len(all_matches),
            "all_reviews_denominator": total,
            "pct_of_all_reviews": round((len(all_matches) / total) * 100, 1) if total else 0.0,
            "replied_low_star": replied_low,
            "unanswered_low_star": len(low_matches) - replied_low,
            "reply_rate_low_pct": round((replied_low / len(low_matches)) * 100, 1) if low_matches else 0.0,
        })
    themes_out.sort(key=lambda x: x["low_star_mentions"], reverse=True)

    # Version table — MUST sum to 100% of total captured reviews!
    by_ver: dict[str, list[dict[str, Any]]] = defaultdict(list)
    unattributed: list[dict[str, Any]] = []
    for r in reviews:
        if r["app_version"]:
            by_ver[r["app_version"]].append(r)
        else:
            unattributed.append(r)

    sorted_vers = sorted(by_ver.items(), key=lambda kv: -len(kv[1]))
    top_vers = sorted_vers[:8]
    tail_vers = sorted_vers[8:]

    version_rows = []
    for ver, items in top_vers:
        one_c = sum(1 for i in items if i["score"] == 1)
        rep_c = sum(1 for i in items if i["has_reply"])
        version_rows.append({
            "version": ver,
            "filter_type": "exact",
            "count": len(items),
            "share_pct": round((len(items) / total) * 100, 1) if total else 0.0,
            "avg_rating": round(sum(i["score"] for i in items) / len(items), 2),
            "one_star_count": one_c,
            "one_star_pct": round((one_c / len(items)) * 100, 1),
            "replied_count": rep_c,
        })

    if tail_vers:
        tail_items = [i for _, lst in tail_vers for i in lst]
        one_c = sum(1 for i in tail_items if i["score"] == 1)
        rep_c = sum(1 for i in tail_items if i["has_reply"])
        version_rows.append({
            "version": f"Other versions ({len(tail_vers)} versions combined)",
            "filter_type": "other_versions",
            "other_version_list": [v for v, _ in tail_vers],
            "count": len(tail_items),
            "share_pct": round((len(tail_items) / total) * 100, 1) if total else 0.0,
            "avg_rating": round(sum(i["score"] for i in tail_items) / len(tail_items), 2),
            "one_star_count": one_c,
            "one_star_pct": round((one_c / len(tail_items)) * 100, 1),
            "replied_count": rep_c,
        })

    if unattributed:
        one_c = sum(1 for i in unattributed if i["score"] == 1)
        rep_c = sum(1 for i in unattributed if i["has_reply"])
        version_rows.append({
            "version": "Unattributed (no version shown on Play Store)",
            "filter_type": "unattributed",
            "count": len(unattributed),
            "share_pct": round((len(unattributed) / total) * 100, 1) if total else 0.0,
            "avg_rating": round(sum(i["score"] for i in unattributed) / len(unattributed), 2),
            "one_star_count": one_c,
            "one_star_pct": round((one_c / len(unattributed)) * 100, 1),
            "replied_count": rep_c,
        })

    # Verify version sum == total
    version_sum = sum(row["count"] for row in version_rows)
    assert version_sum == total, f"Version sum {version_sum} != total {total}"

    return {
        "source": raw["source"],
        "app_id": raw["app_id"],
        "pull_timestamp_utc": raw["pull_timestamp_utc"],
        "store_read_date": raw["store_read_date"],
        "captured_count": total,
        "date_range": {"from": date_from, "to": date_to},
        "official_support": OFFICIAL_SUPPORT,
        "store_metadata": store,
        "calculated_metrics": {
            "score_sum": score_sum,
            "sample_avg_rating": sample_avg,
            "gap_to_headline": gap_to_headline,
            "one_star_count": one_star_count,
            "one_star_share_pct": one_star_share_pct,
            "low_star_count": low_star_count,
            "low_star_share_pct": low_star_share_pct,
            "high_star_count": high_star_count,
            "total_replied": total_replied,
            "overall_reply_rate_pct": round((total_replied / total) * 100, 1) if total else 0.0,
            "low_star_replied": low_replied,
            "low_star_unanswered": low_star_count - low_replied,
            "low_star_reply_rate_pct": round((low_replied / low_star_count) * 100, 1) if low_star_count else 0.0,
            "high_star_replied": high_replied,
            "high_star_reply_rate_pct": round((high_replied / high_star_count) * 100, 1) if high_star_count else 0.0,
            "median_reply_hrs_all": median_val(all_lats),
            "median_reply_hrs_all_n": len(all_lats),
            "median_reply_hrs_low": median_val(low_lats),
            "median_reply_hrs_low_n": len(low_lats),
            "median_reply_hrs_high": median_val(high_lats),
            "median_reply_hrs_high_n": len(high_lats),
        },
        "reply_by_star": reply_by_star,
        "trend_series": trend_series,
        "themes": themes_out,
        "version_table": {
            "rows": version_rows,
            "total_count": version_sum,
        },
        "review_themes": theme_map,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape raw verbatim Astrotalk Play Store reviews and recompute audit metrics.")
    parser.add_argument("--max-reviews", type=int, default=1200, help="Max newest reviews to scrape.")
    args = parser.parse_args()

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Scrape and save RAW data/reviews.json FIRST before any processing
    raw = scrape_raw(max_reviews=args.max_reviews)
    reviews_path = DATA_DIR / "reviews.json"
    reviews_path.write_text(json.dumps(raw, indent=2, ensure_ascii=False))
    print(f"\n[Saved Raw] {reviews_path} ({raw['captured_count']} verbatim reviews)")

    # 2. Remove stale legacy files if present so there is one source of truth
    for legacy in ["playstore.json", "reply_sla.json", "meta.json"]:
        p = DATA_DIR / legacy
        if p.exists():
            p.unlink()

    # 3. Recompute everything strictly from raw data/reviews.json
    reloaded = json.loads(reviews_path.read_text())
    summary = compute_summary(reloaded)
    summary_path = DATA_DIR / "summary.json"
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False))
    print(f"[Saved Summary] {summary_path}")

    cm = summary["calculated_metrics"]
    st = summary["store_metadata"]
    print("\n=== RECOMPUTED AUDIT SUMMARY ===")
    print(f"Pull timestamp : {summary['pull_timestamp_utc']}")
    print(f"Captured count : {summary['captured_count']} ({summary['date_range']['from']} → {summary['date_range']['to']})")
    print(f"Headline store : {st['score']}★ ({st['ratings_total']:,} ratings, {st['reviews_total']:,} reviews, read {summary['store_read_date']})")
    print(f"Scraped avg    : {cm['sample_avg_rating']}★ ({cm['score_sum']}/{summary['captured_count']}), gap {cm['gap_to_headline']:+.2f}★")
    print(f"1★ share       : {cm['one_star_count']} of {summary['captured_count']} ({cm['one_star_share_pct']}%)")
    print(f"1★–2★ share    : {cm['low_star_count']} of {summary['captured_count']} ({cm['low_star_share_pct']}%)")
    print(f"Replies (all)  : {cm['total_replied']} of {summary['captured_count']} ({cm['overall_reply_rate_pct']}%) | median {cm['median_reply_hrs_all']}h (n={cm['median_reply_hrs_all_n']})")
    print(f"Replies (1–2★) : {cm['low_star_replied']} of {cm['low_star_count']} ({cm['low_star_reply_rate_pct']}%)")
    print(f"Replies (4–5★) : {cm['high_star_replied']} of {cm['high_star_count']} ({cm['high_star_reply_rate_pct']}%)")
    print(f"Version sum    : {summary['version_table']['total_count']} == {summary['captured_count']}")
    print("\nReply by star:")
    for r in summary["reply_by_star"]:
        print(f"  {r['star']}★: {r['replied']} of {r['total']} ({r['reply_rate_pct']}%) | median {r['median_reply_hrs']}h")
    print("\nThemes (over 1★–2★):")
    for t in summary["themes"]:
        print(f"  {t['name']}: {t['low_star_mentions']} of {t['low_star_denominator']} ({t['pct_of_low_star']}%) | all={t['all_reviews_mentions']}/{t['all_reviews_denominator']} ({t['pct_of_all_reviews']}%)")


if __name__ == "__main__":
    main()
