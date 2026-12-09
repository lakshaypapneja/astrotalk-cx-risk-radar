(() => {
  "use strict";

  const THEME_LABELS = {
    wallet_refund: "Wallet, Billing & Refunds",
    astro_quality_ai: "AI / Generic & Fake Quality",
    free_chat_stall: "First-Chat Trap & Stalling",
    pushy_upsell: "Pushy Remedies & Upsells",
    availability_tech: "Availability, Support & Bugs",
    other: "General Dissatisfaction",
  };

  let playstoreData = null;
  let replySlaData = null;
  let metaData = null;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const fmtNum = (n) => Number(n || 0).toLocaleString("en-IN");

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

  // ── Tab 1: Live Play Store Teardown ───────────────────────────────────────
  function renderTab1() {
    const ps = playstoreData;
    const gap = (ps.sample_avg_rating - ps.store_score).toFixed(2);

    document.getElementById("badge-playstore").textContent =
      `Play Store: ${fmtNum(ps.sample_size)} Live Reviews`;
    document.getElementById("app-updated-pill").textContent =
      `100% Live · ${ps.date_range.from} → ${ps.date_range.to}`;
    document.getElementById("app-subtitle").textContent =
      `Live analysis of the ${fmtNum(ps.sample_size)} newest Google Play reviews for ${ps.app_title} (${ps.installs} installs, v${ps.current_version}).`;

    document.getElementById("headline-gap-banner").innerHTML = `
      <div>
        <strong>Executive Signal:</strong> Play Store headline shows <strong>${ps.store_score}★</strong> (${fmtNum(ps.store_ratings_total)} ratings),
        but the latest ${fmtNum(ps.sample_size)} reviews average <strong>${ps.sample_avg_rating}★ (${gap}★ drop)</strong> —
        with <strong>${ps.one_star_share_pct}% (1 in ${Math.max(1, Math.round(100 / Math.max(ps.one_star_share_pct, 1)))})</strong> leaving 1★ reviews, led by
        <strong>${esc(ps.themes[0]?.short_label || "Wallet & Billing")}</strong> and <strong>${esc(ps.themes[1]?.short_label || "AI/Quality")}</strong>.
      </div>
      <span class="badge badge-live">Conversion &amp; Trust Lens</span>
    `;

    document.getElementById("app-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Headline Store Rating</div>
        <div class="kpi-value gold">${ps.store_score}★</div>
        <div class="kpi-sub">${fmtNum(ps.store_ratings_total)} total ratings · ${ps.installs} installs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Recent ${fmtNum(ps.sample_size)} Avg</div>
        <div class="kpi-value danger">${ps.sample_avg_rating}★</div>
        <div class="kpi-sub">${gap}★ below headline (${ps.date_range.from} → ${ps.date_range.to})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">1★ Review Share</div>
        <div class="kpi-value danger">${ps.one_star_share_pct}%</div>
        <div class="kpi-sub">${fmtNum(ps.one_star_count)} one-star &amp; ${fmtNum(ps.low_star_count)} total 1★–2★ reviews</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">#1 Friction Driver</div>
        <div class="kpi-value">${ps.themes[0]?.pct_of_low_star || 0}%</div>
        <div class="kpi-sub">${esc(ps.themes[0]?.short_label || "Wallet & Billing")} (${ps.themes[0]?.low_star_mentions || 0} mentions)</div>
      </div>
    `;

    // Trend Chart
    document.getElementById("trend-chart-title").textContent =
      `${ps.trend_granularity} Rating & 1★ Surge Trend`;
    const trend = ps.trend_series || [];
    new Chart(document.getElementById("chart-trend"), {
      type: "line",
      data: {
        labels: trend.map((d) => `${d.period}`),
        datasets: [
          {
            label: "Avg Rating (★)",
            data: trend.map((d) => d.avg_rating),
            borderColor: "#d97706",
            backgroundColor: "rgba(245, 158, 11, 0.14)",
            yAxisID: "yRating",
            tension: 0.3,
            fill: true,
            pointRadius: 3.5,
          },
          {
            label: "1★ Share (%)",
            data: trend.map((d) => d.one_star_pct),
            borderColor: "#dc2626",
            backgroundColor: "rgba(220, 38, 38, 0.08)",
            borderDash: [5, 4],
            yAxisID: "yPct",
            tension: 0.3,
            pointRadius: 3.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const idx = items[0].dataIndex;
                const row = trend[idx];
                return `Reviews: ${row.count} | Dominant ver: v${row.dominant_version}`;
              },
            },
          },
        },
        scales: {
          yRating: {
            type: "linear",
            position: "left",
            min: 1,
            max: 5,
            title: { display: true, text: "Avg Rating (★)" },
          },
          yPct: {
            type: "linear",
            position: "right",
            min: 0,
            max: 60,
            grid: { drawOnChartArea: false },
            title: { display: true, text: "1★ Share (%)" },
          },
        },
      },
    });

    // Themes Chart
    new Chart(document.getElementById("chart-themes"), {
      type: "bar",
      data: {
        labels: ps.themes.map((t) => t.short_label),
        datasets: [
          {
            label: "1★–2★ Mentions",
            data: ps.themes.map((t) => t.low_star_mentions),
            backgroundColor: ["#dc2626", "#b45309", "#d97706", "#7c3aed", "#2563eb"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const t = ps.themes[ctx.dataIndex];
                return `${t.pct_of_low_star}% of all 1★–2★ reviews (${t.one_star_mentions} one-star)`;
              },
            },
          },
        },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: "Mentions in 1★–2★ Reviews" } },
        },
      },
    });

    // Version Release Table
    const vBody = document.getElementById("version-table-body");
    vBody.innerHTML = (ps.version_stats || [])
      .map((v) => {
        const status =
          v.one_star_pct >= 18
            ? '<span class="badge badge-danger">High 1★ Friction</span>'
            : v.one_star_pct >= 13
            ? '<span class="badge badge-light-gold">Watchlist</span>'
            : '<span class="badge badge-light-live">Stable</span>';
        return `
          <tr>
            <td><strong>v${esc(v.version)}</strong></td>
            <td>${fmtNum(v.count)}</td>
            <td><strong>${v.avg_rating}★</strong></td>
            <td style="color:${v.one_star_pct >= 16 ? "#dc2626" : "inherit"};font-weight:600">${v.one_star_pct}%</td>
            <td>${status}</td>
          </tr>
        `;
      })
      .join("");

    // Quote Theme Filter
    const sel = document.getElementById("quote-theme-filter");
    ps.themes.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.key;
      opt.textContent = `${t.short_label} (${t.low_star_mentions})`;
      sel.appendChild(opt);
    });

    const searchInput = document.getElementById("quote-search");
    const renderQuotes = () => {
      const q = (searchInput.value || "").trim().toLowerCase();
      const theme = sel.value;
      const filtered = (ps.quotes || []).filter((item) => {
        if (theme !== "all" && !item.themes.includes(theme)) return false;
        if (q && !item.text.toLowerCase().includes(q)) return false;
        return true;
      });
      document.getElementById("quote-count-label").textContent = `${filtered.length} quotes`;
      const container = document.getElementById("quotes-list");
      if (!filtered.length) {
        container.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">No matching 1★–2★ reviews for this filter.</p>`;
        return;
      }
      container.innerHTML = filtered
        .slice(0, 24)
        .map(
          (item) => `
          <div class="quote-card">
            <div class="quote-meta">
              <span><strong>${esc(item.author)}</strong> · ${"★".repeat(item.rating)} (${item.rating}★)</span>
              <span>${esc(item.date)} · v${esc(item.version)}</span>
            </div>
            <p class="quote-text">“${esc(item.text)}”</p>
            <div class="quote-tags">
              ${item.themes.map((t) => `<span class="tag-chip">${esc(THEME_LABELS[t] || t)}</span>`).join("")}
              ${!item.replied ? '<span class="tag-chip tag-unanswered">No Public Reply</span>' : ""}
            </div>
          </div>
        `
        )
        .join("");
    };
    searchInput.addEventListener("input", renderQuotes);
    sel.addEventListener("change", renderQuotes);
    renderQuotes();
  }

  // ── Tab 2: Public Reply-SLA & Astrologer Quality Radar ────────────────────
  function renderTab2() {
    const sla = replySlaData;
    const fiveStar = sla.reply_by_star.find((r) => r.star === 5) || { replied: 0, total: 0, reply_rate_pct: 0 };
    const walletSla = sla.theme_sla.find((t) => t.key === "wallet_refund") || { unanswered_low_star: 0 };

    document.getElementById("badge-sla").textContent =
      `1★–2★ Replies: ${sla.low_star_reply_rate_pct}% (${sla.low_star_replied}/${sla.low_star_total})`;
    document.getElementById("sla-alert-pill").textContent =
      `${sla.low_star_unanswered} Unanswered 1★–2★ Reviews`;

    document.getElementById("sla-smoking-gun").innerHTML = `
      <div>
        <strong>Smoking-Gun Finding:</strong> Across ${fmtNum(sla.sample_size)} live Play Store reviews, Astrotalk replied to
        <strong>${sla.low_star_replied} out of ${sla.low_star_total} (${sla.low_star_reply_rate_pct}%)</strong> of 1★–2★ complaints —
        while replying to <strong>${fiveStar.replied} out of ${fiveStar.total} (${fiveStar.reply_rate_pct}%)</strong> of 5★ praise reviews
        (median ${sla.median_reply_hrs_high ?? "—"} hrs). Every single wallet/UPI deduction complaint in this window went unanswered publicly.
      </div>
      <span class="badge badge-danger-dark">Trust Leakage</span>
    `;

    document.getElementById("sla-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">1★–2★ Public Reply Rate</div>
        <div class="kpi-value danger">${sla.low_star_reply_rate_pct}%</div>
        <div class="kpi-sub">${sla.low_star_replied} replied / ${sla.low_star_total} low-star reviews</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">5★ Public Reply Rate</div>
        <div class="kpi-value good">${fiveStar.reply_rate_pct}%</div>
        <div class="kpi-sub">${fiveStar.replied} of ${fiveStar.total} five-star reviews got a reply</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Unanswered Wallet Complaints</div>
        <div class="kpi-value danger">${walletSla.unanswered_low_star}</div>
        <div class="kpi-sub">100% of recent billing/UPI/refund 1★–2★ unaddressed</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Median Reply Speed (5★)</div>
        <div class="kpi-value gold">${sla.median_reply_hrs_high ? sla.median_reply_hrs_high + " hrs" : "N/A"}</div>
        <div class="kpi-sub">Ops team is active daily — just targeting the wrong star tier</div>
      </div>
    `;

    // Reply Rate by Star Rating Chart
    new Chart(document.getElementById("chart-reply-star"), {
      type: "bar",
      data: {
        labels: sla.reply_by_star.map((r) => `${r.star}★ (${r.total})`),
        datasets: [
          {
            label: "Public Reply Rate (%)",
            data: sla.reply_by_star.map((r) => r.reply_rate_pct),
            backgroundColor: ["#dc2626", "#ea580c", "#d97706", "#2563eb", "#059669"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const r = sla.reply_by_star[ctx.dataIndex];
                return `${r.replied} replied · ${r.unanswered} unanswered`;
              },
            },
          },
        },
        scales: {
          y: { beginAtZero: true, suggestedMax: 20, title: { display: true, text: "Reply Rate (%)" } },
        },
      },
    });

    // Unanswered by Theme Chart
    new Chart(document.getElementById("chart-theme-unanswered"), {
      type: "bar",
      data: {
        labels: sla.theme_sla.map((t) => t.short_label),
        datasets: [
          {
            label: "Unanswered 1★–2★",
            data: sla.theme_sla.map((t) => t.unanswered_low_star),
            backgroundColor: "#dc2626",
            borderRadius: 6,
          },
          {
            label: "Replied 1★–2★",
            data: sla.theme_sla.map((t) => t.replied_low_star),
            backgroundColor: "#059669",
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, beginAtZero: true, title: { display: true, text: "1★–2★ Mentions" } },
          y: { stacked: true },
        },
      },
    });

    // Unanswered Wallet Spotlight
    const walletContainer = document.getElementById("unanswered-wallet-list");
    walletContainer.innerHTML = (sla.unanswered_wallet_complaints || [])
      .slice(0, 9)
      .map(
        (item) => `
        <div class="quote-card">
          <div class="quote-meta">
            <span><strong>${esc(item.author)}</strong> · ${"★".repeat(item.rating)}</span>
            <span>${esc(item.date)} · v${esc(item.version)}</span>
          </div>
          <p class="quote-text">“${esc(item.text)}”</p>
          <div class="quote-tags">
            <span class="tag-chip tag-unanswered">0 Public Reply · Payment Risk</span>
            <span class="tag-chip">Wallet &amp; Billing</span>
          </div>
        </div>
      `
      )
      .join("");

    // Phase 2 Astrologer Quality Radar Pitch
    const radarItems = [
      {
        title: "1. First-Chat Timer Stalling Detector",
        publicSignal: "Users report astrologers typing slowly or going 'round and round' until the free 5-min timer expires.",
        unlock: "Internal Unlock: Flag astrologers with <25% Free→Paid conversion & >45s median reply gap in minutes 1–4.",
      },
      {
        title: "2. AI / Copy-Paste Script Audit",
        publicSignal: "76 recent low-star mentions cite 'AI', 'generic', or 'fake' predictions — eroding loyal user LTV.",
        unlock: "Internal Unlock: Cosine-similarity check across astrologer chat transcripts to flag templated/LLM copy-paste replies.",
      },
      {
        title: "3. Emergency Chat Availability SLA",
        publicSignal: "Paying users report paying for Emergency Chat only to see the astrologer immediately go unavailable.",
        unlock: "Internal Unlock: Auto-hold payment authorization until astrologer accepts within 60s; penalize ghost-accepts in ranking.",
      },
      {
        title: "4. Pushy Puja / Package Upsell Score",
        publicSignal: "High-intent users complain of fear-based dosha/package pitches before their actual question is answered.",
        unlock: "Internal Unlock: Correlate AstroMall remedy pitch rate vs. 30-day user repeat rate to reward high-trust astrologers.",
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

  // ── Tab 3: Top 5 Quick Fixes + 2 Interactive Prototypes ───────────────────
  function renderTab3() {
    const fixes = [
      {
        num: "Quick Fix #1 · Day 1–7",
        title: "Flip Play Store Reply Routing to 1★–2★ First",
        desc: "Your support team already replies to 119 five-star reviews in ~16 hrs. Re-route that exact queue to 1★–2★ wallet & refund reviews first with a 1-tap ticket link.",
        impact: "Impact: Instant public trust recovery + stops prospective users seeing 100% unanswered billing 1★s.",
      },
      {
        num: "Quick Fix #2 · Day 7–14",
        title: "Auto-Credit Uncredited UPI Recharges Under ₹200",
        desc: "When Razorpay/UPI webhook lags >90s, provisionally credit the wallet or trigger an instant status card instead of forcing users into a dead-end support chat.",
        impact: "Impact: Eliminates #1 complaint theme (28.9% of all 1★–2★ reviews) & protects 1st-recharge retention.",
      },
      {
        num: "Quick Fix #3 · Day 14–21",
        title: "Pre-Authorize (Don't Debit) Emergency Chat",
        desc: "Only capture wallet balance once the astrologer sends their first substantive message within 60 seconds — auto-release if they go offline.",
        impact: "Impact: Ends 'money wasted on unavailable astrologer' disputes completely.",
      },
      {
        num: "Quick Fix #4 · Day 14–30",
        title: "Guarantee 1 Answered Question in Free 1st Chat",
        desc: "Cap astrologer typing delay in free sessions (or pause the free timer while astrologer is typing >20s) so users finish at least 1 real answer before the recharge prompt.",
        impact: "Impact: Directly lifts Free→1st Paid Recharge conversion rate.",
      },
      {
        num: "Quick Fix #5 · Growth Engine",
        title: "Launch 500-City Panchang & Horoscope SEO Pages",
        desc: "Programmatic city-wise pages ('Aaj ka Rashifal Noida', 'Shubh Muhurat Jaipur') that capture high-intent organic search and funnel straight into a verified ₹1/min consult.",
        impact: "Impact: Lowers paid CAC while feeding higher-intent users into the top of funnel.",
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

    initInstantCareBot();
    initCitySeoWidget();
  }

  // Prototype A: 1-Tap Wallet & Session Resolver Bot
  function initInstantCareBot() {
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
        `Namaste! 🙏 I'm <strong>Astrotalk Instant Care</strong>. Having a wallet recharge or session issue? Tap below for an <strong>instant automated check</strong> — no waiting in queue.`,
        "bot"
      );
    };

    const FLOWS = {
      upi: {
        user: "I paid ₹100 via UPI 10 minutes ago. Money deducted from bank, but Astrotalk wallet is still ₹0.",
        bot: `Checking UPI Gateway Ref <code>UTR-9482•••19</code>… ✅<br/><br/>
          <strong>Confirmed:</strong> Payment of <strong>₹100</strong> succeeded at NPCI, delayed in wallet sync.<br/>
          💰 <strong>Action Taken:</strong> Credited <strong>₹100 + ₹15 apology bonus</strong> to your Astrotalk Wallet right now.<br/>
          <em>Resolved in 8 seconds — zero manual ticket needed.</em>`,
      },
      emergency: {
        user: "I paid for Emergency Chat with Acharya R., but after paying it says he is unavailable!",
        bot: `Checking Session <code>#EM-77412</code>… ✅<br/><br/>
          <strong>Confirmed:</strong> Astrologer went offline before sending a reply (0 messages exchanged).<br/>
          🔄 <strong>Action Taken:</strong> Full <strong>₹150 instantly refunded</strong> to your wallet.<br/>
          ✨ Want to connect immediately with <strong>Pt. Vivek (4.9★ · Online Now · 12s avg reply)</strong> at the same rate?`,
      },
      firstchat: {
        user: "My free first chat ended in 3 minutes while the astrologer was still asking my birth details!",
        bot: `Checking Free Session <code>#FC-30198</code>… ✅<br/><br/>
          <strong>Detected:</strong> Astrologer response gap exceeded 40s during onboarding.<br/>
          🎁 <strong>Action Taken:</strong> Unlocked a <strong>fresh 3-minute Free Answer Extension</strong> (timer pauses while astrologer types) so your main question is answered before any recharge.`,
      },
    };

    actionBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const flow = FLOWS[btn.dataset.flow];
        if (!flow) return;
        addMsg(flow.user, "user");
        setTimeout(() => addMsg(flow.bot, "bot"), 260);
      });
    });

    resetBtn.addEventListener("click", reset);
    reset();
  }

  // Prototype B: City-Wise Free Daily Horoscope & Panchang SEO Hook
  function initCitySeoWidget() {
    const citySel = document.getElementById("seo-city");
    const rashiSel = document.getElementById("seo-rashi");
    const genBtn = document.getElementById("seo-generate-btn");
    const out = document.getElementById("seo-preview-output");

    const CITIES = {
      delhi: { name: "Delhi NCR", slug: "delhi-ncr", sunrise: "07:03 AM", abhijit: "11:53 AM – 12:34 PM", rahu: "12:14 PM – 01:31 PM", astrosOnline: 48 },
      mumbai: { name: "Mumbai", slug: "mumbai", sunrise: "07:01 AM", abhijit: "12:11 PM – 12:54 PM", rahu: "12:33 PM – 01:54 PM", astrosOnline: 41 },
      bengaluru: { name: "Bengaluru", slug: "bengaluru", sunrise: "06:31 AM", abhijit: "11:51 AM – 12:36 PM", rahu: "12:14 PM – 01:38 PM", astrosOnline: 36 },
      jaipur: { name: "Jaipur", slug: "jaipur", sunrise: "07:06 AM", abhijit: "11:58 AM – 12:40 PM", rahu: "12:19 PM – 01:37 PM", astrosOnline: 29 },
      lucknow: { name: "Lucknow", slug: "lucknow", sunrise: "06:46 AM", abhijit: "11:39 AM – 12:21 PM", rahu: "12:00 PM – 01:18 PM", astrosOnline: 32 },
      pune: { name: "Pune", slug: "pune", sunrise: "06:56 AM", abhijit: "12:06 PM – 12:50 PM", rahu: "12:28 PM – 01:49 PM", astrosOnline: 27 },
    };

    const RASHIS = {
      aries: { name: "Mesh (Aries)", slug: "aries", lucky: "Saffron · #9", text: "Strong Moon transit favors career decisions before 2 PM. Avoid impulsive financial commitments during Rahu Kaal." },
      taurus: { name: "Vrishabh (Taurus)", slug: "taurus", lucky: "Emerald · #6", text: "Favorable day for pending property or salary conversations. Family clarity improves after sunset." },
      gemini: { name: "Mithun (Gemini)", slug: "gemini", lucky: "Yellow · #5", text: "Communication opens a stalled work opportunity. Double-check travel timing and written agreements." },
      cancer: { name: "Kark (Cancer)", slug: "cancer", lucky: "Pearl White · #2", text: "Emotional clarity around a relationship decision. Best window for important calls is Abhijit Muhurat." },
      leo: { name: "Simha (Leo)", slug: "leo", lucky: "Gold · #1", text: "Leadership visibility peaks today. Keep ego out of partner discussions to lock in long-term gains." },
      virgo: { name: "Kanya (Virgo)", slug: "virgo", lucky: "Mint Green · #5", text: "Detail-oriented work pays off. Good day to review investments or switch career tracks." },
      libra: { name: "Tula (Libra)", slug: "libra", lucky: "Ivory · #7", text: "Balance returns in partnership matters. A delayed payment or response is likely to clear by evening." },
      scorpio: { name: "Vrishchik (Scorpio)", slug: "scorpio", lucky: "Maroon · #9", text: "High intuition day — trust your first read on a business or relationship crossroads." },
    };

    const renderSeo = () => {
      const c = CITIES[citySel.value] || CITIES.delhi;
      const r = RASHIS[rashiSel.value] || RASHIS.aries;
      out.innerHTML = `
        <div class="seo-url">astrotalk.com/today-horoscope/${c.slug}/${r.slug}</div>
        <h4 class="seo-title">${esc(r.name)} Today in ${esc(c.name)} · Live Local Panchang</h4>
        <div class="seo-panchang-grid">
          <div class="seo-pill">Sunrise<strong>${esc(c.sunrise)}</strong></div>
          <div class="seo-pill">Abhijit Muhurat<strong>${esc(c.abhijit)}</strong></div>
          <div class="seo-pill">Rahu Kaal<strong>${esc(c.rahu)}</strong></div>
        </div>
        <p class="seo-forecast">
          <strong>Daily Signal (${esc(r.lucky)}):</strong> ${esc(r.text)}
        </p>
        <div class="seo-cta-box">
          <div class="seo-cta-text">
            <strong>${c.astrosOnline} Verified Vedic Astrologers Online in ${esc(c.name)}</strong>
            1st Question Guaranteed · Timer pauses if astrologer takes &gt;20s
          </div>
          <button class="btn btn-primary" onclick="alert('SEO Funnel Preview: Deep-links user straight into Astrotalk app with city=${c.slug}, rashi=${r.slug}, and ₹1/min verified first-chat offer!')">
            Ask 1st Question @ ₹1 →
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
    try {
      const [psRes, slaRes, metaRes] = await Promise.all([
        fetch("data/playstore.json"),
        fetch("data/reply_sla.json"),
        fetch("data/meta.json"),
      ]);
      if (!psRes.ok || !slaRes.ok || !metaRes.ok) {
        throw new Error("Could not load local JSON files from data/");
      }
      playstoreData = await psRes.json();
      replySlaData = await slaRes.json();
      metaData = await metaRes.json();

      renderTab1();
      renderTab2();
      renderTab3();

      document.getElementById("footer-meta").textContent =
        `100% Live Google Play data collected ${metaData.generated_at_utc} · Prepared by ${metaData.prepared_by}`;
    } catch (err) {
      console.error(err);
      document.getElementById("headline-gap-banner").innerHTML =
        `<div><strong>Error loading data:</strong> Serve this folder via a local HTTP server (e.g., <code>python3 -m http.server 8080</code>).</div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
