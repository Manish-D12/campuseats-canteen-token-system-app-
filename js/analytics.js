// analytics.js — dashboard: revenue, count, top items, status mix.
// Uses Chart.js from CDN.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, Fmt } = global.CE.UI;

  function statsToday() {
    const today = global.CE.Seed.todayKey();
    const orders = Store.get("orders", []).filter((o) => o.slotDate === today);
    const revenue = orders
      .filter((o) => o.status !== "cancelled" && o.status !== "expired")
      .reduce((a, o) => a + o.totalPaise, 0);
    const count = orders.length;
    const collected = orders.filter((o) => o.status === "collected").length;
    const active = orders.filter((o) => o.status === "pending" || o.status === "preparing" || o.status === "ready").length;
    return { revenue, count, collected, active };
  }

  function topItems(n = 5) {
    const today = global.CE.Seed.todayKey();
    const menu = Store.get("menu", []);
    const counts = {};
    Store.get("orders", [])
      .filter((o) => o.slotDate === today && o.status !== "cancelled")
      .forEach((o) =>
        o.items.forEach((ci) => {
          counts[ci.id] = (counts[ci.id] || 0) + ci.qty;
        })
      );
    return Object.entries(counts)
      .map(([id, qty]) => ({ id, qty, item: menu.find((m) => m.id === id) }))
      .filter((x) => x.item)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, n);
  }

  // Bucket orders by hour from createdAt — for today.
  function ordersByHour() {
    const today = global.CE.Seed.todayKey();
    const settings = Store.get("settings", {});
    const [oh] = (settings.canteenOpen || "08:00").split(":").map(Number);
    const [ch] = (settings.canteenClose || "20:00").split(":").map(Number);
    const labels = [];
    const counts = [];
    const orders = Store.get("orders", []).filter((o) => o.slotDate === today && o.status !== "cancelled");
    for (let h = oh; h <= ch; h++) {
      labels.push(`${h.toString().padStart(2, "0")}:00`);
      counts.push(orders.filter((o) => new Date(o.createdAt).getHours() === h).length);
    }
    return { labels, counts };
  }

  function statusMix() {
    const today = global.CE.Seed.todayKey();
    const orders = Store.get("orders", []).filter((o) => o.slotDate === today);
    const mix = { pending: 0, preparing: 0, ready: 0, collected: 0, expired: 0, cancelled: 0 };
    orders.forEach((o) => (mix[o.status] = (mix[o.status] || 0) + 1));
    return mix;
  }

  let charts = []; // track for re-render cleanup

  function destroyCharts() {
    charts.forEach((c) => { try { c.destroy(); } catch (e) {} });
    charts = [];
  }

  function render(container) {
    destroyCharts();
    container.innerHTML = "";
    const s = statsToday();

    container.appendChild(
      el("div", { class: "section-head" }, [
        el("div", {}, [
          el("h1", { class: "display h1" }, "Dashboard"),
          el("p", { class: "sub" }, `Snapshot for ${new Date().toLocaleDateString([], { weekday: "long", day: "2-digit", month: "long" })}.`),
        ]),
        el("button", { class: "btn btn-secondary btn-sm", onClick: () => render(container) }, "Refresh"),
      ])
    );

    container.appendChild(
      el("div", { class: "stats-grid" }, [
        statTile("Revenue today", Money.fmt(s.revenue), "All non-cancelled orders", "accent"),
        statTile("Orders today", String(s.count), `${s.collected} collected · ${s.active} active`),
        statTile("Active queue", String(s.active), "Pending + preparing + ready"),
        statTile("Avg ticket", s.count ? Money.fmt(Math.round(s.revenue / s.count)) : "—", "Revenue ÷ orders"),
      ])
    );

    // Charts row
    const chartsRow = el("div", { class: "chart-row" }, [
      el("div", { class: "chart-wrap" }, [
        el("h3", {}, "Orders by hour"),
        el("canvas", { id: "chart-hours", height: "240" }),
      ]),
      el("div", { class: "chart-wrap" }, [
        el("h3", {}, "Status mix"),
        el("canvas", { id: "chart-status", height: "240" }),
      ]),
    ]);
    container.appendChild(chartsRow);

    // Top items
    const top = topItems(5);
    container.appendChild(
      el("div", { class: "chart-wrap", style: "margin-top: 16px;" }, [
        el("h3", {}, "Top items today"),
        top.length === 0
          ? el("p", { class: "muted" }, "No orders yet today.")
          : el("div", {}, top.map(({ item, qty }, idx) => topRow(item, qty, idx, top[0].qty))),
      ])
    );

    // Build charts after canvases are in the DOM.
    if (typeof Chart === "undefined") return;

    // Pull tokens from CSS so charts look themed.
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--ink").trim() || "#1F2A30";
    const accent = css.getPropertyValue("--accent").trim() || "#2F6F4E";
    const line = css.getPropertyValue("--line").trim() || "#E5E1D8";
    const muted = css.getPropertyValue("--muted").trim() || "#6B7480";
    Chart.defaults.color = muted;
    Chart.defaults.font.family = "Inter, system-ui, sans-serif";
    Chart.defaults.borderColor = line;

    const h = ordersByHour();
    charts.push(new Chart(document.getElementById("chart-hours"), {
      type: "bar",
      data: {
        labels: h.labels,
        datasets: [{ label: "Orders", data: h.counts, backgroundColor: accent, borderRadius: 6 }],
      },
      options: {
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: line } },
          x: { grid: { display: false } },
        },
      },
    }));

    const sm = statusMix();
    charts.push(new Chart(document.getElementById("chart-status"), {
      type: "doughnut",
      data: {
        labels: Object.keys(sm).map(Fmt.capitalize),
        datasets: [{
          data: Object.values(sm),
          backgroundColor: [
            "#C99A2A", // pending
            "#B8552B", // preparing
            "#2F6F4E", // ready
            "#1F2A30", // collected
            "#B23A2E", // expired
            "#8A93A0", // cancelled
          ],
          borderColor: "transparent",
        }],
      },
      options: {
        plugins: { legend: { position: "bottom" } },
        cutout: "62%",
      },
    }));
  }

  function statTile(label, value, delta, accent) {
    return el("div", { class: `stat ${accent || ""}` }, [
      el("span", { class: "label" }, label),
      el("span", { class: "value" }, value),
      el("span", { class: "delta" }, delta || ""),
    ]);
  }

  function topRow(item, qty, idx, max) {
    const pct = max ? Math.round((qty / max) * 100) : 0;
    return el("div", { style: "display: grid; grid-template-columns: 24px 1fr 60px; align-items: center; gap: 12px; padding: 8px 0;" }, [
      el("span", { class: "muted tnum" }, `#${idx + 1}`),
      el("div", {}, [
        el("div", { style: "display: flex; justify-content: space-between; font-size: 14px; font-weight: 600; margin-bottom: 4px;" }, [
          el("span", {}, item.name),
          el("span", { class: "muted", style: "font-weight: 400;" }, `${Money.fmt(item.pricePaise)}`),
        ]),
        el("div", { class: "stock-bar" }, [el("span", { style: `width: ${pct}%` })]),
      ]),
      el("span", { class: "tnum right", style: "text-align: right; font-weight: 600;" }, `${qty} sold`),
    ]);
  }

  global.CE.Analytics = { render };
})(window);
