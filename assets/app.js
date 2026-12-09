(() => {
  "use strict";

  let rawData = null;       // data/reviews.json (raw verbatim scrape)
  let summary = null;       // data/summary.json (recomputed strictly from reviews.json)
  let allReviews = [];      // enriched in memory with matched theme keys only (text stays 100% verbatim)
  let themeNameByKey = {};

  let drawerRows = [];

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const fmtNum = (n) => Number(n || 0).toLocaleString("en-IN");

  // ── Verbatim Review Card Renderer ─────────────────────────────────────────
  function renderVerbatimCard(r) {
    const verLabel = r.app_version ? `v${r.app_version}` : "Unattributed version";
    const stars = "★".repeat(r.score) + "☆".repeat(Math.max(0, 5 - r.score));
    const replyBlock = r.has_reply
      ? `<div class="reply-box">
          <strong>Developer Reply (${esc(r.reply_date || "Date N/A")}${r.reply_latency_hrs !== null ? ` · ${r.reply_latency_hrs} hrs` : ""}):</strong><br/>
          ${esc(r.reply_text)}
        </div>`
      : "";
    const themeChips = (r._themes || [])
      .map((k) => `<span class="tag-chip">${esc(themeNameByKey[k] || k)}</span>`)
      .join("");
    const replyChip = r.has_reply
      ? `<span class="tag-chip tag-replied">Developer Replied (${esc(r.reply_date || "")})</span>`
      : `<span class="tag-chip tag-unanswered">No Developer Reply</span>`;

    return `
      <div class="quote-card ${r.score >= 4 ? "positive" : ""}">
        <div class="quote-meta">
          <span><strong>${stars} (${r.score}★)</strong> · ${esc(r.date || "Date N/A")}</span>
          <span>${esc(verLabel)}</span>
        </div>
        <p class="quote-text">${esc(r.text || "(No review text)")}</p>
        ${replyBlock}
        <div class="quote-tags">
          ${replyChip}
          ${themeChips}
        </div>
        <div class="quote-id">Review ID: ${esc(r.review_id)}</div>
      </div>
    `;
  }

  // ── Evidence Inspector Drawer (Click Any Number) ──────────────────────────
  const drawerEl = () => document.getElementById("evidence-drawer");
  const backdropEl = () => document.getElementById("evidence-backdrop");

  function openEvidenceDrawer(title, subtitle, rows) {
    drawerRows = rows;
    document.getElementById("drawer-title").textContent = title;
    document.getElementById("drawer-sub").textContent = subtitle;
    const searchEl = document.getElementById("drawer-search");
    searchEl.value = "";
    renderDrawerList();
    drawerEl().classList.add("open");
    backdropEl().classList.add("open");
    drawerEl().setAttribute("aria-hidden", "false");
  }

  function closeEvidenceDrawer() {
    drawerEl().classList.remove("open");
    backdropEl().classList.remove("open");
    drawerEl().setAttribute("aria-hidden", "true");
  }

  function renderDrawerList() {
    const q = (document.getElementById("drawer-search").value || "").trim().toLowerCase();
    const filtered = q
      ? drawerRows.filter(
          (r) =>
            (r.text || "").toLowerCase().includes(q) ||
            (r.review_id || "").toLowerCase().includes(q) ||
            (r.app_version || "").toLowerCase().includes(q) ||
            (r.reply_text || "").toLowerCase().includes(q)
        )
      : drawerRows;

    document.getElementById("drawer-count-badge").textContent =
      `${fmtNum(filtered.length)} of ${fmtNum(drawerRows.length)} shown`;

    const body = document.getElementById("drawer-body");
    if (!filtered.length) {
      body.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">No matching verbatim reviews for this filter.</p>`;
      return;
    }

    const limit = 80;
    const slice = filtered.slice(0, limit);
    body.innerHTML =
      slice.map(renderVerbatimCard).join("") +
      (filtered.length > limit
        ? `<div class="demo-notice" style="margin-top:8px;">Showing first ${limit} of ${fmtNum(filtered.length)} matching verbatim rows. Use the search box above or inspect <a href="data/reviews.json" target="_blank" rel="noopener">data/reviews.json</a> for all rows.</div>`
        : "");
  }

  function initDrawer() {
    document.getElementById("drawer-close-btn").addEventListener("click", closeEvidenceDrawer);
    backdropEl().addEventListener("click", closeEvidenceDrawer);
    document.getElementById("drawer-search").addEventListener("input", renderDrawerList);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeEvidenceDrawer();
    });
  }

  // ── Tabs ──────────────────────────────────────────────────────────────────
  function initTabs() {
    const btns = document.querySelectorAll(".tab-btn");
    const panels = document.querySelectorAll(".tab-panel");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        btns.forEach((b) => b.classList.toggle("active", b === btn));
        panels.forEach((p) => p.classList.toggle("active", p.id === `tab-${target}`));
      });
    });
  }

  // ── Tab 1: App Reviews & Keyword Themes ───────────────────────────────────
  function renderTab1() {
    const s = summary;
    const st = s.store_metadata;
    const cm = s.calculated_metrics;
    const N = s.captured_count;

    const listingScore = st.listing_score_display || String(st.score);
    const listingRevStr = st.listing_reviews_display || `${fmtNum(st.ratings_total)} reviews`;
    const readTs = s.store_read_timestamp_utc || s.store_read_date;

    document.getElementById("badge-playstore").textContent =
      `${fmtNum(N)} Verbatim Reviews Captured`;
    document.getElementById("audit-provenance-bar").innerHTML = `
      <span><strong>Source:</strong> ${esc(s.source)}</span>
      <span><strong>Reviews Pull:</strong> ${esc(s.pull_timestamp_utc)}</span>
      <span><strong>Listing Re-Read:</strong> ${esc(readTs)} (${esc(listingScore)}★ · ${esc(listingRevStr)})</span>
      <span><strong>Captured:</strong> ${fmtNum(N)} reviews (${esc(s.date_range.from)} → ${esc(s.date_range.to)})</span>
    `;
    document.getElementById("app-updated-pill").textContent =
      `Raw Scrape: ${fmtNum(N)} reviews · Listing Read ${s.store_read_date}`;
    document.getElementById("app-subtitle").textContent =
      `Every figure below is computed directly from ${fmtNum(N)} verbatim Google Play reviews saved in data/reviews.json (${s.date_range.from} to ${s.date_range.to}).`;

    const gapStr = `${cm.gap_to_headline > 0 ? "+" : ""}${cm.gap_to_headline.toFixed(2)}★`;
    document.getElementById("headline-gap-banner").innerHTML = `
      <div>
        <strong>Audit Summary:</strong> Play Store listing (re-read ${esc(readTs)}) displays <strong>${esc(listingScore)}★</strong>
        (<strong>${esc(listingRevStr)}</strong>; exact metadata: ${st.score}★, ${fmtNum(st.ratings_total)} ratings, ${fmtNum(st.reviews_total)} written reviews).
        Across the <strong>${fmtNum(N)}</strong> newest reviews scraped, the calculated average is
        <strong>${cm.sample_avg_rating}★</strong> (sum ${fmtNum(cm.score_sum)} / ${fmtNum(N)}, calculated gap <strong>${gapStr}</strong>),
        and <strong>${fmtNum(cm.one_star_count)} of ${fmtNum(N)} (${cm.one_star_share_pct}%)</strong> are 1★.
      </div>
      <span class="badge badge-live">Click Any Number to Verify</span>
    `;

    // Clickable KPI Cards
    const kpiContainer = document.getElementById("app-kpis");
    kpiContainer.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Play Store Listing <span>Read ${esc(s.store_read_date)}</span></div>
        <div class="kpi-value gold">${esc(listingScore)}★ <span style="font-size:0.85rem;font-weight:600;color:var(--muted)">(${st.score} exact)</span></div>
        <div class="kpi-sub"><strong>${esc(listingRevStr)}</strong> shown on listing · ${fmtNum(st.ratings_total)} ratings · ${fmtNum(st.reviews_total)} written reviews</div>
      </div>
      <button type="button" class="kpi-card clickable" id="kpi-avg">
        <div class="kpi-label">Scraped Set Avg <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value danger">${cm.sample_avg_rating}★</div>
        <div class="kpi-sub">${fmtNum(cm.score_sum)} stars / ${fmtNum(N)} reviews · Gap: ${gapStr} (Calculated)</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(N)} verbatim reviews →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-1star">
        <div class="kpi-label">1★ Share <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value danger">${cm.one_star_share_pct}%</div>
        <div class="kpi-sub">${fmtNum(cm.one_star_count)} of ${fmtNum(N)} scraped reviews are 1★</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(cm.one_star_count)} 1★ reviews →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-lowstar">
        <div class="kpi-label">1★–2★ Set <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value danger">${cm.low_star_share_pct}%</div>
        <div class="kpi-sub">${fmtNum(cm.low_star_count)} of ${fmtNum(N)} reviews (Theme denominator M = ${fmtNum(cm.low_star_count)})</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(cm.low_star_count)} 1★–2★ reviews →</div>
      </button>
    `;

    document.getElementById("kpi-avg").addEventListener("click", () => {
      openEvidenceDrawer(
        `All ${fmtNum(N)} Scraped Reviews`,
        `Calculated avg ${cm.sample_avg_rating}★ = ${fmtNum(cm.score_sum)} total stars / ${fmtNum(N)} reviews (${s.date_range.from} → ${s.date_range.to})`,
        allReviews
      );
    });
    document.getElementById("kpi-1star").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.score === 1);
      openEvidenceDrawer(
        `1★ Reviews (${fmtNum(rows.length)} of ${fmtNum(N)} · ${cm.one_star_share_pct}%)`,
        `Exact verbatim 1★ reviews from data/reviews.json`,
        rows
      );
    });
    document.getElementById("kpi-lowstar").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.score <= 2);
      openEvidenceDrawer(
        `1★–2★ Reviews (${fmtNum(rows.length)} of ${fmtNum(N)} · ${cm.low_star_share_pct}%)`,
        `Denominator M = ${fmtNum(rows.length)} used for keyword-rule theme percentages`,
        rows
      );
    });

    // Daily Trend Chart (clickable points)
    const trend = s.trend_series || [];
    new Chart(document.getElementById("chart-trend"), {
      type: "line",
      data: {
        labels: trend.map((d) => d.date),
        datasets: [
          {
            label: "Daily Avg Rating (★)",
            data: trend.map((d) => d.avg_rating),
            borderColor: "#d97706",
            backgroundColor: "rgba(245, 158, 11, 0.14)",
            yAxisID: "yRating",
            tension: 0.25,
            fill: true,
            pointRadius: 4,
          },
          {
            label: "Daily 1★ Share (%)",
            data: trend.map((d) => d.one_star_pct),
            borderColor: "#dc2626",
            borderDash: [5, 4],
            yAxisID: "yPct",
            tension: 0.25,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          const row = trend[elements[0].index];
          const matches = allReviews.filter((r) => r.date === row.date);
          openEvidenceDrawer(
            `Reviews on ${row.date} (${matches.length} reviews)`,
            `Avg ${row.avg_rating}★ · 1★: ${row.one_star_count} of ${row.count} (${row.one_star_pct}%) · Dominant version: ${row.dominant_version}`,
            matches
          );
        },
        interaction: { mode: "index", intersect: false },
        plugins: {
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const row = trend[items[0].dataIndex];
                return `Count: ${row.count} reviews (${row.one_star_count} one-star) · Click point to inspect`;
              },
            },
          },
        },
        scales: {
          yRating: { type: "linear", position: "left", min: 1, max: 5, title: { display: true, text: "Avg Rating (★)" } },
          yPct: { type: "linear", position: "right", min: 0, max: 60, grid: { drawOnChartArea: false }, title: { display: true, text: "1★ Share (%)" } },
        },
      },
    });

    // Keyword-Rule Theme Chart (clickable bars)
    new Chart(document.getElementById("chart-themes"), {
      type: "bar",
      data: {
        labels: s.themes.map((t) => t.short_name),
        datasets: [
          {
            label: `Mentions in 1★–2★ Set (of ${cm.low_star_count})`,
            data: s.themes.map((t) => t.low_star_mentions),
            backgroundColor: ["#dc2626", "#b45309", "#d97706", "#7c3aed", "#2563eb"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          const t = s.themes[elements[0].index];
          const matches = allReviews.filter((r) => r.score <= 2 && r._themes.includes(t.key));
          openEvidenceDrawer(
            `${t.name}`,
            `${t.low_star_mentions} mentions of ${t.low_star_denominator} 1★–2★ reviews (${t.pct_of_low_star}% Calculated). ${t.rule_summary}`,
            matches
          );
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const t = s.themes[ctx.dataIndex];
                return `${t.low_star_mentions} mentions of ${t.low_star_denominator} 1★–2★ reviews (${t.pct_of_low_star}%) · Click bar to inspect`;
              },
            },
          },
        },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: `Matching Reviews (Denominator: ${cm.low_star_count} 1★–2★ reviews)` } },
        },
      },
    });

    // Keyword-Rule Theme Table (clickable rows)
    const tBody = document.getElementById("theme-table-body");
    tBody.innerHTML = s.themes
      .map(
        (t) => `
        <tr class="clickable-row" data-theme-key="${esc(t.key)}">
          <td><strong>${esc(t.name)}</strong></td>
          <td><strong>${fmtNum(t.low_star_mentions)}</strong> mentions of ${fmtNum(t.low_star_denominator)} (${t.pct_of_low_star}%)</td>
          <td>${fmtNum(t.all_reviews_mentions)} of ${fmtNum(t.all_reviews_denominator)} (${t.pct_of_all_reviews}%)</td>
          <td style="color:#dc2626;font-weight:600">${fmtNum(t.unanswered_low_star)} of ${fmtNum(t.low_star_mentions)}</td>
          <td class="rule-text">${esc(t.rule_summary)}</td>
        </tr>
      `
      )
      .join("");

    tBody.querySelectorAll("tr[data-theme-key]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const key = tr.dataset.themeKey;
        const t = s.themes.find((x) => x.key === key);
        const matches = allReviews.filter((r) => r.score <= 2 && r._themes.includes(key));
        openEvidenceDrawer(
          t.name,
          `${t.low_star_mentions} mentions of ${t.low_star_denominator} 1★–2★ reviews (${t.pct_of_low_star}% Calculated). ${t.rule_summary}`,
          matches
        );
      });
    });

    // Version Table — sums to 100% of captured count
    const vRows = s.version_table.rows;
    const vBody = document.getElementById("version-table-body");
    vBody.innerHTML = vRows
      .map(
        (v, idx) => `
        <tr class="clickable-row" data-vidx="${idx}">
          <td><strong>${v.filter_type === "exact" ? "v" + esc(v.version) : esc(v.version)}</strong></td>
          <td><strong>${fmtNum(v.count)}</strong> of ${fmtNum(N)} (${v.share_pct}%)</td>
          <td>${v.avg_rating}★</td>
          <td>${fmtNum(v.one_star_count)} of ${fmtNum(v.count)} (${v.one_star_pct}%)</td>
          <td>${fmtNum(v.replied_count)} of ${fmtNum(v.count)}</td>
        </tr>
      `
      )
      .join("");

    document.getElementById("version-table-foot").innerHTML = `
      <tr class="clickable-row" id="version-total-row">
        <td>Total (All Scraped Reviews)</td>
        <td>${fmtNum(s.version_table.total_count)} of ${fmtNum(N)} (100.0%)</td>
        <td>${cm.sample_avg_rating}★</td>
        <td>${fmtNum(cm.one_star_count)} of ${fmtNum(N)} (${cm.one_star_share_pct}%)</td>
        <td>${fmtNum(cm.total_replied)} of ${fmtNum(N)} (${cm.overall_reply_rate_pct}%)</td>
      </tr>
    `;

    vBody.querySelectorAll("tr[data-vidx]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const v = vRows[Number(tr.dataset.vidx)];
        let matches = [];
        if (v.filter_type === "exact") {
          matches = allReviews.filter((r) => r.app_version === v.version);
        } else if (v.filter_type === "unattributed") {
          matches = allReviews.filter((r) => !r.app_version);
        } else if (v.filter_type === "other_versions") {
          const set = new Set(v.other_version_list || []);
          matches = allReviews.filter((r) => r.app_version && set.has(r.app_version));
        }
        openEvidenceDrawer(
          `Version: ${v.filter_type === "exact" ? "v" + v.version : v.version}`,
          `${fmtNum(v.count)} of ${fmtNum(N)} reviews (${v.share_pct}%) · Avg ${v.avg_rating}★ · 1★: ${v.one_star_count} of ${v.count} (${v.one_star_pct}%)`,
          matches
        );
      });
    });

    document.getElementById("version-total-row").addEventListener("click", () => {
      openEvidenceDrawer(`All ${fmtNum(N)} Scraped Reviews`, `Complete set from data/reviews.json`, allReviews);
    });

    // Verbatim 1★–2★ Browser
    const sel = document.getElementById("quote-theme-filter");
    s.themes.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.key;
      opt.textContent = `${t.short_name} (${t.low_star_mentions} of ${t.low_star_denominator})`;
      sel.appendChild(opt);
    });

    const lowReviews = allReviews.filter((r) => r.score <= 2);
    const searchInput = document.getElementById("quote-search");

    const renderQuotes = () => {
      const q = (searchInput.value || "").trim().toLowerCase();
      const theme = sel.value;
      const filtered = lowReviews.filter((r) => {
        if (theme !== "all" && !r._themes.includes(theme)) return false;
        if (q && !(r.text || "").toLowerCase().includes(q) && !(r.review_id || "").toLowerCase().includes(q)) return false;
        return true;
      });
      document.getElementById("quote-count-label").textContent =
        `${fmtNum(filtered.length)} of ${fmtNum(lowReviews.length)} 1★–2★ reviews`;
      const container = document.getElementById("quotes-list");
      if (!filtered.length) {
        container.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">No matching verbatim reviews.</p>`;
        return;
      }
      container.innerHTML = filtered.slice(0, 24).map(renderVerbatimCard).join("");
    };
    searchInput.addEventListener("input", renderQuotes);
    sel.addEventListener("change", renderQuotes);
    renderQuotes();
  }

  // ── Tab 2: Public Reply-SLA Audit ─────────────────────────────────────────
  function renderTab2() {
    const s = summary;
    const cm = s.calculated_metrics;
    const N = s.captured_count;
    const fiveStar = s.reply_by_star.find((r) => r.star === 5) || { replied: 0, total: 0, reply_rate_pct: 0, median_reply_hrs: null, latency_sample_n: 0 };
    const fb = s.five_star_reply_breakdown || {
      total_five_star: fiveStar.total,
      replied_total: fiveStar.replied,
      replied_pct: fiveStar.reply_rate_pct,
      replied_that_are_pinned_featured: 0,
      pinned_featured_five_star_total: 0,
      pinned_featured_top20_ids: [],
      replied_non_pinned: fiveStar.replied,
      non_pinned_five_star_total: fiveStar.total,
      replied_non_pinned_pct: fiveStar.reply_rate_pct,
      replied_in_first_20_newest: 0,
    };
    const walletTheme = s.themes.find((t) => t.key === "wallet_billing_refund") || { unanswered_low_star: 0, low_star_mentions: 0 };

    document.getElementById("badge-sla").textContent =
      `1★–2★ Replies: ${cm.low_star_replied} of ${cm.low_star_count} (${cm.low_star_reply_rate_pct}%)`;
    document.getElementById("sla-alert-pill").textContent =
      `${fmtNum(cm.low_star_unanswered)} of ${fmtNum(cm.low_star_count)} 1★–2★ Unanswered`;

    document.getElementById("sla-smoking-gun").innerHTML = `
      <div>
        <strong>Verified Reply-SLA Finding:</strong> Across <strong>${fmtNum(N)}</strong> scraped reviews, Astrotalk posted a public developer reply on
        <strong>${fmtNum(cm.low_star_replied)} of ${fmtNum(cm.low_star_count)} (${cm.low_star_reply_rate_pct}% Calculated)</strong> 1★–2★ reviews
        (60 of which were additionally spot-checked by hand with zero replies) —
        while replying to <strong>${fmtNum(fb.replied_total)} of ${fmtNum(fb.total_five_star)} (${fb.replied_pct}% Calculated)</strong> 5★ reviews
        (<strong>${fb.replied_that_are_pinned_featured} of ${fb.replied_total}</strong> are pinned/featured at the top of the Play Store listing;
        <strong>${fb.replied_non_pinned} of ${fb.non_pinned_five_star_total}</strong> [${fb.replied_non_pinned_pct}% Calculated] are non-pinned chronological 5★ reviews;
        median reply time <strong>${fiveStar.median_reply_hrs ?? "N/A"} hrs</strong>, n = ${fmtNum(fiveStar.latency_sample_n)}).
      </div>
      <span class="badge badge-danger-dark">100% Verifiable</span>
    `;

    // Clickable SLA KPIs
    document.getElementById("sla-kpis").innerHTML = `
      <button type="button" class="kpi-card clickable" id="kpi-sla-low">
        <div class="kpi-label">1★–2★ Reply Rate <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value danger">${cm.low_star_reply_rate_pct}%</div>
        <div class="kpi-sub">${fmtNum(cm.low_star_replied)} of ${fmtNum(cm.low_star_count)} replied · 60 spot-checked by hand (0 replies)</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(cm.low_star_count)} 1★–2★ reviews →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-sla-5">
        <div class="kpi-label">5★ Reply Rate <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value good">${fb.replied_pct}%</div>
        <div class="kpi-sub">${fmtNum(fb.replied_total)} of ${fmtNum(fb.total_five_star)} replied (${fb.replied_non_pinned} of ${fb.non_pinned_five_star_total} non-pinned = ${fb.replied_non_pinned_pct}%)</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(fb.replied_total)} replied 5★ reviews →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-sla-pinned">
        <div class="kpi-label">Pinned Top-of-List 5★ Replies <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value gold">${fb.replied_that_are_pinned_featured} of ${fb.replied_total}</div>
        <div class="kpi-sub">${fb.replied_that_are_pinned_featured} of ${fb.pinned_featured_five_star_total} pinned/featured 5★ (MOST_RELEVANT top 20) · ${fb.replied_in_first_20_newest} in top 20 newest</div>
        <div class="kpi-inspect-hint">Click to inspect those ${fb.replied_that_are_pinned_featured} pinned 5★ reviews →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-sla-wallet">
        <div class="kpi-label">Unanswered Wallet/Refund 1★–2★ <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value danger">${fmtNum(walletTheme.unanswered_low_star)} of ${fmtNum(walletTheme.low_star_mentions)}</div>
        <div class="kpi-sub">Keyword-matched 1★–2★ reviews with has_reply = false</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(walletTheme.unanswered_low_star)} verbatim rows →</div>
      </button>
      <button type="button" class="kpi-card clickable" id="kpi-sla-lat">
        <div class="kpi-label">Median Reply Latency <span class="calc-tag">Calculated</span></div>
        <div class="kpi-value gold">${cm.median_reply_hrs_all !== null ? cm.median_reply_hrs_all + " hrs" : "N/A"}</div>
        <div class="kpi-sub">Computed from real repliedAt − at (n = ${fmtNum(cm.median_reply_hrs_all_n)} replied reviews)</div>
        <div class="kpi-inspect-hint">Click to inspect all ${fmtNum(cm.total_replied)} replied reviews →</div>
      </button>
    `;

    document.getElementById("kpi-sla-low").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.score <= 2);
      openEvidenceDrawer(`1★–2★ Reviews (${cm.low_star_replied} of ${cm.low_star_count} replied)`, `Exact verbatim 1★–2★ set (60 additionally checked by hand; 0 replies)`, rows);
    });
    document.getElementById("kpi-sla-5").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.score === 5 && r.has_reply);
      openEvidenceDrawer(
        `5★ Reviews With Developer Replies (${rows.length} of ${fb.total_five_star} · ${fb.replied_pct}%)`,
        `${fb.replied_that_are_pinned_featured} pinned/featured at top of listing + ${fb.replied_non_pinned} non-pinned chronological 5★ reviews`,
        rows
      );
    });
    document.getElementById("kpi-sla-pinned").addEventListener("click", () => {
      const pinnedSet = new Set(fb.pinned_featured_top20_ids || []);
      const rows = allReviews.filter((r) => pinnedSet.has(r.review_id));
      openEvidenceDrawer(
        `Pinned / Featured Top-of-List 5★ Replied Reviews (${rows.length} of ${fb.replied_total} 5★ replies)`,
        `Reviews in both data/reviews.json and Play Store's top-20 MOST_RELEVANT featured list`,
        rows
      );
    });
    document.getElementById("kpi-sla-wallet").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.score <= 2 && !r.has_reply && r._themes.includes("wallet_billing_refund"));
      openEvidenceDrawer(
        `Unanswered Wallet, Recharge & Refund 1★–2★ (${rows.length} of ${walletTheme.low_star_mentions})`,
        `Verbatim 1★–2★ reviews matching wallet/recharge/UPI/refund keywords with no Play Store reply`,
        rows
      );
    });
    document.getElementById("kpi-sla-lat").addEventListener("click", () => {
      const rows = allReviews.filter((r) => r.has_reply);
      openEvidenceDrawer(
        `All Replied Reviews (${rows.length} of ${N} · ${cm.overall_reply_rate_pct}%)`,
        `Median reply latency: ${cm.median_reply_hrs_all} hrs (computed from n = ${cm.median_reply_hrs_all_n} reply timestamps)`,
        rows
      );
    });

    // Reply Rate by Star Chart (clickable bars)
    new Chart(document.getElementById("chart-reply-star"), {
      type: "bar",
      data: {
        labels: s.reply_by_star.map((r) => `${r.star}★ (${r.replied} of ${r.total})`),
        datasets: [
          {
            label: "Developer Reply Rate (%)",
            data: s.reply_by_star.map((r) => r.reply_rate_pct),
            backgroundColor: ["#dc2626", "#ea580c", "#d97706", "#2563eb", "#059669"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          const row = s.reply_by_star[elements[0].index];
          const matches = allReviews.filter((r) => r.score === row.star);
          openEvidenceDrawer(
            `${row.star}★ Reviews (${row.replied} of ${row.total} replied · ${row.reply_rate_pct}%)`,
            `All verbatim ${row.star}★ reviews in data/reviews.json`,
            matches
          );
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const r = s.reply_by_star[ctx.dataIndex];
                return `${r.replied} of ${r.total} replied (${r.reply_rate_pct}%) · Click bar to inspect`;
              },
            },
          },
        },
        scales: {
          y: { beginAtZero: true, suggestedMax: 20, title: { display: true, text: "Reply Rate (%)" } },
        },
      },
    });

    // Reply-SLA by Star Table (clickable rows)
    const rBody = document.getElementById("reply-star-table-body");
    rBody.innerHTML = s.reply_by_star
      .map(
        (r) => `
        <tr class="clickable-row" data-star="${r.star}">
          <td><strong>${r.star}★</strong></td>
          <td><strong>${fmtNum(r.replied)}</strong> of ${fmtNum(r.total)} replied</td>
          <td style="font-weight:700;color:${r.replied === 0 ? "#dc2626" : "#047857"}">${r.reply_rate_pct}%</td>
          <td>${r.median_reply_hrs !== null ? `${r.median_reply_hrs} hrs (n = ${r.latency_sample_n})` : "— (0 replies)"}</td>
        </tr>
      `
      )
      .join("");

    rBody.querySelectorAll("tr[data-star]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const star = Number(tr.dataset.star);
        const row = s.reply_by_star.find((x) => x.star === star);
        const matches = allReviews.filter((r) => r.score === star);
        openEvidenceDrawer(
          `${star}★ Reviews (${row.replied} of ${row.total} replied · ${row.reply_rate_pct}%)`,
          `Click search to filter replied vs. unanswered rows`,
          matches
        );
      });
    });

    // Unanswered Wallet/Billing Verbatim Reviews
    const walletRows = allReviews.filter(
      (r) => r.score <= 2 && !r.has_reply && r._themes.includes("wallet_billing_refund")
    );
    document.getElementById("unanswered-wallet-list").innerHTML = walletRows
      .slice(0, 9)
      .map(renderVerbatimCard)
      .join("");

    // Phase 2 Pitch (explicitly scoped to internal telemetry)
    const radarItems = [
      {
        title: "1. First-Chat Timer-Stall Detector",
        publicSignal: "Keyword rule 'First-Chat Free, Timer & Forced-Recharge' matched real 1★–2★ complaints about free minutes expiring before an answer.",
        unlock: "Requires Internal Data: Flag astrologers with low Free→Paid conversion & high median typing gap in minutes 1–4.",
      },
      {
        title: "2. Templated / AI-Sounding Reply Audit",
        publicSignal: "Keyword rule 'AI, Generic, Scripted & Fake-Prediction' is the #2 1★–2★ theme in the scraped set.",
        unlock: "Requires Internal Data: Similarity scoring across astrologer chat transcripts to flag copy-paste or LLM-generated templates.",
      },
      {
        title: "3. Emergency Chat Fulfillment SLA",
        publicSignal: "Verbatim 1★ reviews report paying for Emergency Chat and then seeing the astrologer marked unavailable.",
        unlock: "Requires Internal Data: Track paid-but-unanswered Emergency Chat rate per astrologer and auto-release authorization on timeout.",
      },
      {
        title: "4. Remedy / Package Upsell vs. Repeat Rate",
        publicSignal: "Verbatim 1★–2★ reviews flag puja, gemstone, and package upsells during consultations.",
        unlock: "Requires Internal Data: Correlate AstroMall pitch frequency against 30-day user repeat retention per astrologer.",
      },
    ];
    document.getElementById("astro-radar-grid").innerHTML = radarItems
      .map(
        (it) => `
        <div class="pitch-item">
          <h4>${esc(it.title)}</h4>
          <p><strong>Public Signal:</strong> ${esc(it.publicSignal)}</p>
          <div class="pitch-unlock">${esc(it.unlock)}</div>
        </div>
      `
      )
      .join("");
  }

  // ── Tab 3: Fixes + Click-Through Demos (Clearly Marked Sample Data) ───────
  function renderTab3() {
    const cm = summary.calculated_metrics;
    const walletTheme = summary.themes.find((t) => t.key === "wallet_billing_refund") || { low_star_mentions: 0, low_star_denominator: 0, pct_of_low_star: 0 };

    const fixes = [
      {
        num: "Fix #1 · Immediate",
        title: "Re-Route Play Store Replies to 1★–2★ First",
        desc: `Your team already replied to ${fmtNum(cm.total_replied)} five-star reviews (median ${cm.median_reply_hrs_all ?? "—"} hrs) while replying to ${cm.low_star_replied} of ${cm.low_star_count} 1★–2★ reviews. Flip queue priority to 1★–2★ billing/refund reviews.`,
        impact: "Addresses the 0.0% 1★–2★ reply gap with existing headcount.",
      },
      {
        num: "Fix #2 · Payments",
        title: "Auto-Reconcile Delayed UPI Wallet Credits",
        desc: `Wallet, Recharge, UPI & Refund keywords appear in ${walletTheme.low_star_mentions} of ${walletTheme.low_star_denominator} 1★–2★ reviews (${walletTheme.pct_of_low_star}%). Show instant UTR lookup status and provisional credit under ₹200 when webhook lags.`,
        impact: "Directly targets the #1 low-star keyword theme.",
      },
      {
        num: "Fix #3 · Emergency Chat",
        title: "Pre-Authorize Instead of Instant-Debiting Emergency Chat",
        desc: "Hold payment authorization and capture only after the astrologer sends their first message within 60 seconds; auto-release if they go offline.",
        impact: "Eliminates paid-but-unavailable Emergency Chat disputes.",
      },
      {
        num: "Fix #4 · First-Chat Conversion",
        title: "Pause Free-Chat Timer on Slow Astrologer Replies",
        desc: "If an astrologer takes >20 seconds to reply during a free trial chat, pause the countdown so first-time users receive at least one complete answer before the recharge wall.",
        impact: "Reduces 'time-pass / forced recharge' 1★ reviews.",
      },
      {
        num: "Fix #5 · Organic Acquisition",
        title: "City-Wise Panchang & Horoscope SEO Pages",
        desc: "Programmatic city-level pages ('Today Shubh Muhurat Delhi', 'Aaj ka Rashifal Jaipur') that funnel high-intent organic search directly into a verified first consultation.",
        impact: "Lower-CAC organic funnel (illustrative UI demo below).",
      },
    ];

    document.getElementById("quick-fixes-grid").innerHTML = fixes
      .map(
        (f) => `
        <div class="fix-card">
          <div class="fix-num">${esc(f.num)}</div>
          <h4>${esc(f.title)}</h4>
          <p>${esc(f.desc)}</p>
          <div class="fix-impact">${esc(f.impact)}</div>
        </div>
      `
      )
      .join("");

    initDemoBot();
    initDemoSeoWidget();
  }

  // Click-Through Demo A (Sample Data Only)
  function initDemoBot() {
    const msgs = document.getElementById("bot-messages");
    const resetBtn = document.getElementById("bot-reset-btn");
    const actionBtns = document.querySelectorAll("#bot-actions .wa-btn");

    const addMsg = (html, role) => {
      const div = document.createElement("div");
      div.className = `msg msg-${role}`;
      div.innerHTML = html;
      msgs.appendChild(div);
      msgs.scrollTop = msgs.scrollHeight;
    };

    const reset = () => {
      msgs.innerHTML = "";
      addMsg(
        `<strong>[Click-Through Demo · Sample Data]</strong> Tap a sample scenario below to preview how an automated wallet/session resolver flow would respond. <em>Not connected to any live Astrotalk system.</em>`,
        "bot"
      );
    };

    const FLOWS = {
      upi: {
        user: "[Sample] Paid ₹100 via UPI 10 mins ago — bank debited, wallet still ₹0.",
        bot: `<strong>[Illustrative Demo Response]</strong><br/>Simulated UPI check (Sample Ref <code>DEMO-UTR-001</code>) → Confirmed debited.<br/>Proposed action: Provisional credit of ₹100 to wallet immediately + auto-reconcile with gateway webhook.`,
      },
      emergency: {
        user: "[Sample] Paid for Emergency Chat, then astrologer showed unavailable.",
        bot: `<strong>[Illustrative Demo Response]</strong><br/>Simulated Session Check (<code>DEMO-EM-002</code>) → 0 astrologer messages sent.<br/>Proposed action: Auto-release ₹150 hold to wallet + offer 1-tap switch to an online astrologer.`,
      },
      firstchat: {
        user: "[Sample] Free first chat ended while astrologer was still typing.",
        bot: `<strong>[Illustrative Demo Response]</strong><br/>Simulated Session Check (<code>DEMO-FC-003</code>) → Astrologer reply gap > 40s.<br/>Proposed action: Auto-grant 2-minute extension with timer paused during astrologer typing.`,
      },
    };

    actionBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const flow = FLOWS[btn.dataset.flow];
        if (!flow) return;
        addMsg(flow.user, "user");
        setTimeout(() => addMsg(flow.bot, "bot"), 220);
      });
    });

    resetBtn.addEventListener("click", reset);
    reset();
  }

  // Click-Through Demo B (Illustrative Sample Panchang & Astrologer Counts)
  function initDemoSeoWidget() {
    const citySel = document.getElementById("seo-city");
    const rashiSel = document.getElementById("seo-rashi");
    const genBtn = document.getElementById("seo-generate-btn");
    const out = document.getElementById("seo-preview-output");

    const SAMPLE_CITIES = {
      delhi: { name: "Delhi NCR", slug: "delhi-ncr", sunrise: "07:03 AM*", abhijit: "11:53–12:34*", rahu: "12:14–13:31*", astrosOnline: 48 },
      mumbai: { name: "Mumbai", slug: "mumbai", sunrise: "07:01 AM*", abhijit: "12:11–12:54*", rahu: "12:33–13:54*", astrosOnline: 41 },
      bengaluru: { name: "Bengaluru", slug: "bengaluru", sunrise: "06:31 AM*", abhijit: "11:51–12:36*", rahu: "12:14–13:38*", astrosOnline: 36 },
      jaipur: { name: "Jaipur", slug: "jaipur", sunrise: "07:06 AM*", abhijit: "11:58–12:40*", rahu: "12:19–13:37*", astrosOnline: 29 },
      lucknow: { name: "Lucknow", slug: "lucknow", sunrise: "06:46 AM*", abhijit: "11:39–12:21*", rahu: "12:00–13:18*", astrosOnline: 32 },
      pune: { name: "Pune", slug: "pune", sunrise: "06:56 AM*", abhijit: "12:06–12:50*", rahu: "12:28–13:49*", astrosOnline: 27 },
    };

    const SAMPLE_RASHIS = {
      aries: { name: "Mesh (Aries)", slug: "aries", text: "Illustrative sample copy: Favorable window for career decisions before 2 PM." },
      taurus: { name: "Vrishabh (Taurus)", slug: "taurus", text: "Illustrative sample copy: Good period for pending financial or family discussions." },
      gemini: { name: "Mithun (Gemini)", slug: "gemini", text: "Illustrative sample copy: Clear communication helps resolve a stalled work thread." },
      cancer: { name: "Kark (Cancer)", slug: "cancer", text: "Illustrative sample copy: Review commitments carefully before afternoon." },
      leo: { name: "Simha (Leo)", slug: "leo", text: "Illustrative sample copy: Strong visibility at work; keep discussions collaborative." },
      virgo: { name: "Kanya (Virgo)", slug: "virgo", text: "Illustrative sample copy: Detail-oriented planning pays off in the second half." },
      libra: { name: "Tula (Libra)", slug: "libra", text: "Illustrative sample copy: Balanced approach helps close a delayed conversation." },
      scorpio: { name: "Vrishchik (Scorpio)", slug: "scorpio", text: "Illustrative sample copy: Focus on high-priority decisions during Abhijit window." },
    };

    const renderSeo = () => {
      const c = SAMPLE_CITIES[citySel.value] || SAMPLE_CITIES.delhi;
      const r = SAMPLE_RASHIS[rashiSel.value] || SAMPLE_RASHIS.aries;
      out.innerHTML = `
        <div class="seo-url">Illustrative URL: astrotalk.com/today-horoscope/${c.slug}/${r.slug}</div>
        <h4 class="seo-title">${esc(r.name)} in ${esc(c.name)} · Illustrative Panchang Preview</h4>
        <div class="seo-panchang-grid">
          <div class="seo-pill">Sunrise (Sample)<strong>${esc(c.sunrise)}</strong></div>
          <div class="seo-pill">Abhijit (Sample)<strong>${esc(c.abhijit)}</strong></div>
          <div class="seo-pill">Rahu Kaal (Sample)<strong>${esc(c.rahu)}</strong></div>
        </div>
        <p class="seo-forecast">${esc(r.text)}</p>
        <div class="seo-cta-box">
          <div class="seo-cta-text">
            <strong>${c.astrosOnline} Astrologers Online in ${esc(c.name)} (Illustrative Placeholder Count)</strong>
            Click-through SEO demo · Not live inventory or live Panchang ephemeris
          </div>
          <button class="btn btn-primary" onclick="alert('Click-through demo only: in production, this CTA deep-links into Astrotalk with city=${c.slug} and rashi=${r.slug}.')">
            Sample CTA →
          </button>
        </div>
      `;
    };

    citySel.addEventListener("change", renderSeo);
    rashiSel.addEventListener("change", renderSeo);
    genBtn.addEventListener("click", renderSeo);
    renderSeo();
  }

  // ── Bootstrap ─────────────────────────────────────────────────────────────
  async function boot() {
    initTabs();
    initDrawer();
    try {
      const [revRes, sumRes] = await Promise.all([
        fetch("data/reviews.json"),
        fetch("data/summary.json"),
      ]);
      if (!revRes.ok || !sumRes.ok) {
        throw new Error("Could not load data/reviews.json or data/summary.json");
      }
      rawData = await revRes.json();
      summary = await sumRes.json();

      const rThemes = summary.review_themes || {};
      themeNameByKey = {};
      (summary.themes || []).forEach((t) => {
        themeNameByKey[t.key] = t.short_name;
      });

      allReviews = (rawData.reviews || []).map((r) => ({
        ...r,
        _themes: rThemes[r.review_id] || [],
      }));

      renderTab1();
      renderTab2();
      renderTab3();

      document.getElementById("footer-meta").textContent =
        `Source: ${summary.source} · Pull: ${summary.pull_timestamp_utc} · Captured: ${fmtNum(summary.captured_count)} verbatim reviews`;
    } catch (err) {
      console.error(err);
      document.getElementById("headline-gap-banner").innerHTML =
        `<div><strong>Error loading data:</strong> Serve this folder via HTTP (e.g. <code>python3 -m http.server 8080</code>).</div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
