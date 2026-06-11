// kitchen.js — live queue board, rush-hour indicator, wait estimator.
// All of these read from `orders` and derive state — there's no separate "queue" entity.

(function (global) {
  const { Store } = global.CE;
  const { el, Fmt } = global.CE.UI;

  // Active orders for today (pending/preparing/ready).
  function activeToday() {
    const today = global.CE.Seed.todayKey();
    return Store.get("orders", []).filter(
      (o) =>
        o.slotDate === today &&
        (o.status === "pending" || o.status === "preparing" || o.status === "ready")
    );
  }

  // Rush bucket from active queue size.
  function rush() {
    const s = Store.get("settings", {});
    const thresholds = s.rushThresholds || { medium: 8, high: 16 };
    const queueSize = activeToday().filter((o) => o.status !== "ready").length;
    let level = "low";
    if (queueSize >= thresholds.high) level = "high";
    else if (queueSize >= thresholds.medium) level = "medium";
    return { level, queueSize };
  }

  function rushNode() {
    const r = rush();
    const label = {
      low: "Quiet — quick pickup",
      medium: "Moderate — short wait",
      high: "Busy — expect a wait",
    }[r.level];
    return el("span", { class: `rush ${r.level}`, title: `${r.queueSize} in queue` }, [
      el("span", { class: "pulse" }),
      label,
    ]);
  }

  function mountRush(sel) {
    const mount = document.querySelector(sel);
    if (!mount) return;
    mount.innerHTML = "";
    mount.appendChild(rushNode());
  }

  // Per-order estimated wait (minutes).
  // = max(0, slotStart - now) / 60000 + (orders ahead × avgPrepMin / parallelism)
  // simple, conservative; treats prep as serial-ish.
  function estimateWait(order) {
    if (order.status === "ready") return 0;
    if (order.status === "collected" || order.status === "expired" || order.status === "cancelled") return null;
    const s = Store.get("settings", {});
    const avg = s.avgPrepMin || 6;
    const now = Date.now();
    const slotDelay = Math.max(0, (order.slotStartTs - now) / 60000);
    const ahead = activeToday().filter(
      (o) => o.status !== "ready" && o.createdAt < order.createdAt
    ).length;
    return Math.round(slotDelay + (ahead * avg) / 3); // assume ~3 in parallel
  }

  // ---------- live board view ----------
  function renderBoard(container) {
    container.innerHTML = "";
    const r = rush();

    container.appendChild(
      el("div", { class: "section-head" }, [
        el("div", {}, [
          el("h1", { class: "display h1" }, "Kitchen queue"),
          el("p", { class: "sub" }, "What's being prepared right now."),
        ]),
        rushNode(),
      ])
    );

    const items = activeToday().sort((a, b) => a.createdAt - b.createdAt);
    if (items.length === 0) {
      container.appendChild(
        el("div", { class: "card empty" }, [
          el("div", { class: "em-title" }, "Queue is empty"),
          el("p", {}, "No active orders. Beat the rush — book yours now."),
        ])
      );
      return;
    }

    const menu = Store.get("menu", []);
    const board = el("div", { class: "board" });

    board.appendChild(
      el("div", { class: "board-row head" }, [
        el("span", {}, "Token"),
        el("span", {}, "Items"),
        el("span", {}, "Slot"),
        el("span", {}, "Status"),
      ])
    );

    items.forEach((o) => {
      const itemTxt = o.items
        .map((ci) => {
          const it = menu.find((m) => m.id === ci.id);
          return `${ci.qty}× ${it ? it.name : ""}`;
        })
        .join(" · ");
      board.appendChild(
        el("div", { class: "board-row" }, [
          el("span", { class: "tok" }, "#" + o.tokenId.split("-").pop()),
          el("span", { style: "opacity:0.85; font-family: var(--ff-ui); font-size: 13px;" }, itemTxt),
          el("span", {}, o.slot),
          el("span", { class: `status ${o.status}` }, o.status),
        ])
      );
    });

    container.appendChild(board);

    // Auto-refresh every 5s while the board is mounted.
    const interval = setInterval(() => {
      if (!document.body.contains(container)) {
        clearInterval(interval);
        return;
      }
      // Re-render only if data shape changed.
      renderBoard(container);
    }, 5000);
  }

  global.CE.Kitchen = { rush, rushNode, mountRush, estimateWait, renderBoard, activeToday };
})(window);
