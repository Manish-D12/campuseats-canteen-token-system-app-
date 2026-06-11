// orders.js — student-side order history, favorites, quick re-order, token detail.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, toast, Fmt, modal } = global.CE.UI;
  const { Auth, Tokens, Cart, Wallet } = global.CE;

  function getMine() {
    const u = Auth.currentUser();
    if (!u) return [];
    return Store.get("orders", [])
      .filter((o) => o.userId === u.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  // ---------- favorites ----------
  function favorites(userId) {
    return Store.get("favorites", {})[userId] || [];
  }
  function toggleFavorite(userId, itemId) {
    const all = Store.get("favorites", {});
    const list = all[userId] || [];
    const i = list.indexOf(itemId);
    if (i >= 0) list.splice(i, 1);
    else list.push(itemId);
    all[userId] = list;
    Store.set("favorites", all);
  }

  // Quick re-order: clone the cart from a past order (subject to current stock).
  function reorderFrom(orderId) {
    const order = Store.get("orders", []).find((o) => o.id === orderId);
    if (!order) return;
    const menu = Store.get("menu", []);
    const cart = Cart.getCart();
    let skipped = 0;
    order.items.forEach((ci) => {
      const item = menu.find((m) => m.id === ci.id);
      if (!item) { skipped++; return; }
      const existing = cart.items.find((x) => x.id === item.id);
      const wantedQty = (existing?.qty || 0) + ci.qty;
      const s = global.CE.Menu.stockState(item);
      if (s.state === "off" || wantedQty > s.remaining) { skipped++; return; }
      if (existing) existing.qty = wantedQty;
      else cart.items.push({ id: item.id, qty: ci.qty });
    });
    Cart.saveCart(cart);
    toast(skipped ? `Re-ordered (${skipped} item${skipped > 1 ? "s" : ""} skipped — out of stock)` : "Re-ordered to cart", "ok");
    location.hash = "#/cart";
  }

  // ---------- history view ----------
  function renderHistory(container) {
    const u = Auth.currentUser();
    Tokens.expireStale();
    const mine = getMine();
    container.innerHTML = "";

    container.appendChild(
      el("div", { class: "section-head" }, [
        el("div", {}, [
          el("h1", { class: "display h1" }, "My orders"),
          el("p", { class: "sub" }, "All your tokens — past and present."),
        ]),
      ])
    );

    if (!mine.length) {
      container.appendChild(
        el("div", { class: "card empty" }, [
          el("div", { class: "em-title" }, "No orders yet"),
          el("p", {}, "Once you book a token, it'll show up here."),
          el("div", { style: "margin-top: 16px;" }, [
            el("a", { class: "btn btn-primary", href: "#/menu" }, "Browse menu"),
          ]),
        ])
      );
      return;
    }

    const list = el("div", {});
    mine.forEach((o) => list.appendChild(orderRow(o)));
    container.appendChild(list);
  }

  function orderRow(o) {
    const menu = Store.get("menu", []);
    const names = o.items.map((ci) => {
      const it = menu.find((m) => m.id === ci.id);
      return `${ci.qty}× ${it ? it.name : "(removed)"}`;
    }).join(" · ");

    return el("div", { class: "order-row" }, [
      el("span", { class: "tid" }, o.tokenId.replace(/^TKN-\d+-/, "#")),
      el("div", { class: "col gap-1" }, [
        el("div", { style: "font-weight:600;" }, names),
        el("div", { class: "summary" },
          `${Fmt.date(o.createdAt)} · slot ${o.slot} · ${Money.fmt(o.totalPaise)} · via ${o.payMethod}`
        ),
      ]),
      el("div", { class: "order-actions" }, [
        el("span", { class: `badge ${Tokens.statusBadgeClass[o.status]}` }, Tokens.statusLabel[o.status]),
        el("a", { class: "btn btn-secondary btn-sm", href: `#/order/${o.id}` }, "View token"),
        el("button", {
          class: "btn btn-ghost btn-sm",
          onClick: () => reorderFrom(o.id),
        }, "Re-order"),
      ]),
    ]);
  }

  // ---------- token detail view ----------
  // One satisfying confetti pop — green + white + brand copper. Fires once, no loop.
  function celebrate() {
    if (typeof confetti !== "function") return;
    const colors = ["#2F6F4E", "#FFFFFF", "#B8552B"];
    confetti({
      particleCount: 120,
      spread: 70,
      startVelocity: 45,
      origin: { y: 0.35 },
      colors,
      disableForReducedMotion: true,
    });
  }

  function renderToken(container, orderId) {
    const o = Store.get("orders", []).find((x) => x.id === orderId);
    if (!o) {
      container.innerHTML = "<p>Order not found.</p>";
      return;
    }
    Tokens.expireStale();
    container.innerHTML = "";

    const menu = Store.get("menu", []);
    container.appendChild(
      el("div", { class: "section-head" }, [
        el("div", {}, [
          el("a", { href: "#/orders", class: "muted", style: "font-size:13px;" }, "← All orders"),
          el("h1", { class: "display h1", style: "margin-top: 4px;" }, "Your token"),
        ]),
        el("span", { class: `badge ${Tokens.statusBadgeClass[o.status]}` }, Tokens.statusLabel[o.status]),
      ])
    );

    const qrMount = el("div", { class: "qr" });
    const tokenCard = el("div", { class: "token-card" }, [
      qrMount,
      el("div", { class: "col gap-2" }, [
        el("span", { class: "muted", style: "text-transform:uppercase;font-size:12px;letter-spacing:0.1em;" }, "Token"),
        el("div", { class: "tid" }, o.tokenId),
        el("div", { class: "muted" }, `Pickup slot ${o.slot} · ${Fmt.date(o.createdAt)}`),
        el("div", { class: "row gap-2", style: "margin-top: 8px;" }, [
          el("button", {
            class: "btn btn-secondary btn-sm",
            onClick: () => Tokens.downloadQR(Tokens.qrPayload(o), `${o.tokenId}.svg`),
          }, "Download QR"),
          (o.status === "pending" || o.status === "preparing") &&
            el("button", {
              class: "btn btn-ghost btn-sm",
              onClick: () => cancelOrder(o, container),
            }, "Cancel order"),
        ]),
      ]),
    ]);
    container.appendChild(tokenCard);
    Tokens.renderQR(qrMount, Tokens.qrPayload(o), 160);

    // Celebrate a freshly-placed order with a single confetti burst (campus colors).
    if (global.CE._celebrateOrderId === o.id) {
      delete global.CE._celebrateOrderId;
      celebrate();
    }

    // Item summary + total
    const summary = el("div", { class: "card", style: "margin-top: 16px;" }, [
      el("h3", { class: "display h3", style: "margin-bottom: 12px;" }, "Order summary"),
      ...o.items.map((ci) => {
        const it = menu.find((m) => m.id === ci.id);
        return el("div", { class: "row between", style: "padding: 6px 0;" }, [
          el("span", {}, `${ci.qty} × ${it ? it.name : "(removed)"}`),
          el("span", { class: "tnum muted" }, Money.fmt((it?.pricePaise || 0) * ci.qty)),
        ]);
      }),
      el("hr", { class: "hairline" }),
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Subtotal"), el("span", { class: "tnum" }, Money.fmt(o.subPaise))]),
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Service charge"), el("span", { class: "tnum" }, Money.fmt(o.servicePaise))]),
      el("div", { class: "row between", style: "font-weight:700; margin-top: 8px;" }, [
        el("span", {}, "Total"), el("span", { class: "tnum" }, Money.fmt(o.totalPaise)),
      ]),
      el("div", { class: "muted", style: "margin-top: 8px; font-size: 12px;" },
        `Paid via ${o.payMethod}${o.payStatus === "due" ? " (due at counter)" : ""}`),
    ]);
    container.appendChild(summary);

    // Wait-estimate / instructions card
    const k = global.CE.Kitchen;
    const wait = k.estimateWait(o);
    container.appendChild(
      el("div", { class: "card", style: "margin-top: 16px;" }, [
        el("h3", { class: "display h3", style: "margin-bottom: 8px;" }, "What's next"),
        el("p", { class: "muted" }, wait
          ? `Estimated wait: about ${wait} min from when prep starts. We'll notify you when it's ready.`
          : "Your token is no longer active."),
      ])
    );
  }

  // Clear a Pay Later debt tied to this order (used when an order is cancelled).
  function clearLaterDebtFor(o) {
    if (o.payMethod !== "later") return;
    const d = global.CE.PayLater.get(o.userId);
    if (d && d.orderId === o.id) global.CE.PayLater.clear(o.userId);
  }

  async function cancelOrder(o, container) {
    const ok = await global.CE.UI.confirm("Cancel this order? Any wallet payment is refunded.", { okLabel: "Cancel order", danger: true });
    if (!ok) return;
    const orders = Store.get("orders", []);
    const i = orders.findIndex((x) => x.id === o.id);
    if (i < 0) return;
    orders[i].status = "cancelled";
    orders[i].cancelledAt = Date.now();
    Store.set("orders", orders);
    // Refund wallet, restock items.
    if (o.payMethod === "wallet") Wallet.topUp(o.userId, o.totalPaise);
    // A cancelled Pay Later order clears its outstanding debt.
    clearLaterDebtFor(o);
    const menu = Store.get("menu", []);
    o.items.forEach((ci) => {
      const m = menu.find((x) => x.id === ci.id);
      if (m) m.soldToday = Math.max(0, m.soldToday - ci.qty);
    });
    Store.set("menu", menu);
    global.CE.UI.Notif.add(o.userId, `Token ${o.tokenId} cancelled. ${o.payMethod === "wallet" ? "Refunded to wallet." : ""}`);
    toast("Order cancelled", "ok");
    renderToken(container, o.id);
  }

  // ---------- favorites view (under #/favorites) ----------
  function renderFavorites(container, onAdd) {
    const u = Auth.currentUser();
    container.innerHTML = "";
    const favIds = favorites(u.id);
    const menu = Store.get("menu", []);
    container.appendChild(
      el("div", { class: "section-head" }, [
        el("div", {}, [
          el("h1", { class: "display h1" }, "Favorites"),
          el("p", { class: "sub" }, "Star the things you order again and again."),
        ]),
      ])
    );

    const favItems = menu.filter((m) => favIds.includes(m.id));
    if (favItems.length === 0) {
      container.appendChild(
        el("div", { class: "card empty" }, [
          el("div", { class: "em-title" }, "No favorites yet"),
          el("p", {}, "Tap the star on a menu card to save it here."),
        ])
      );
      return;
    }
    const grid = el("div", { class: "menu-grid" });
    favItems.forEach((it) => {
      const card = el("div", { class: "menu-card" }, [
        el("div", { class: "top" }, [
          el("div", { class: "col gap-1" }, [
            el("h3", { class: "name" }, it.name),
            el("p", { class: "desc" }, it.desc),
          ]),
          el("span", { class: "price tnum" }, Money.fmt(it.pricePaise)),
        ]),
        el("div", { class: "row gap-2 wrap" }, [
          el("span", { class: `badge ${it.diet}` }, [el("span", { class: `diet-dot ${it.diet}` }), it.diet]),
          el("span", { class: "badge" }, it.category),
        ]),
        el("div", { class: "meta" }, [
          el("button", { class: "btn btn-ghost btn-sm", onClick: () => { toggleFavorite(u.id, it.id); renderFavorites(container, onAdd); } }, "Remove"),
          el("button", { class: "btn btn-primary btn-sm", onClick: () => Cart.add(it) }, "Add to cart"),
        ]),
      ]);
      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  global.CE.Orders = {
    getMine,
    renderHistory,
    renderToken,
    renderFavorites,
    favorites,
    toggleFavorite,
    reorderFrom,
  };
})(window);
