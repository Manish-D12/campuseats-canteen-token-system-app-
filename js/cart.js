// cart.js — cart state, slot picker, totals, daily-limit checks at add time.
// Cart is stored in localStorage so a refresh doesn't blow it away.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, $, toast, Fmt } = global.CE.UI;
  const { stockState } = global.CE.Menu;

  const KEY = "cart";

  function getCart() {
    return Store.get(KEY, { items: [], slot: null });
  }
  function saveCart(c) {
    Store.set(KEY, c);
    publish();
  }
  function clearCart() {
    Store.remove(KEY);
    publish();
  }

  function publish() {
    document.dispatchEvent(new CustomEvent("cart:change"));
  }

  // ---------- item ops ----------
  function add(item) {
    const cart = getCart();
    const existing = cart.items.find((x) => x.id === item.id);
    const qty = (existing?.qty || 0) + 1;
    if (!canAdd(item, qty)) return;
    if (existing) existing.qty = qty;
    else cart.items.push({ id: item.id, qty: 1 });
    saveCart(cart);
    toast(`Added ${item.name}`, "ok", 1800);
  }

  function setQty(itemId, qty) {
    const cart = getCart();
    const i = cart.items.findIndex((x) => x.id === itemId);
    if (i < 0) return;
    if (qty <= 0) {
      cart.items.splice(i, 1);
    } else {
      const item = (Store.get("menu", [])).find((m) => m.id === itemId);
      if (!item || !canAdd(item, qty)) return;
      cart.items[i].qty = qty;
    }
    saveCart(cart);
  }

  // canAdd guards against exceeding daily cap.
  function canAdd(item, qty) {
    const s = stockState(item);
    if (s.state === "off") {
      toast("That item is unavailable today.", "warn");
      return false;
    }
    if (qty > s.remaining) {
      toast(`Only ${s.remaining} of ${item.name} left today.`, "warn");
      return false;
    }
    return true;
  }

  // ---------- totals ----------
  function totals(cart = getCart()) {
    const menu = Store.get("menu", []);
    const lines = cart.items.map((ci) => {
      const item = menu.find((m) => m.id === ci.id);
      const sub = (item?.pricePaise || 0) * ci.qty;
      return { item, qty: ci.qty, subPaise: sub };
    });
    const sub = lines.reduce((a, l) => a + l.subPaise, 0);
    // 5% service charge — typical canteen flavour, not GST.
    const service = Math.round(sub * 0.05);
    const total = sub + service;
    return { lines, subPaise: sub, servicePaise: service, totalPaise: total };
  }

  // ---------- slots ----------
  // Generate slots from settings.canteenOpen → close, in slotMinutes chunks.
  // Skip past slots if now > slot start. Each slot shows pending count.
  function slots() {
    const s = Store.get("settings", {});
    const slotMin = s.slotMinutes || 15;
    const [oh, om] = (s.canteenOpen || "08:00").split(":").map(Number);
    const [ch, cm] = (s.canteenClose || "20:00").split(":").map(Number);
    const out = [];
    const now = new Date();
    const start = new Date(now);
    start.setHours(oh, om, 0, 0);
    const end = new Date(now);
    end.setHours(ch, cm, 0, 0);

    const orders = Store.get("orders", []);
    const today = global.CE.Seed.todayKey();

    for (let t = new Date(start); t < end; t = new Date(t.getTime() + slotMin * 60000)) {
      const slotStart = new Date(t);
      const slotEnd = new Date(t.getTime() + slotMin * 60000);
      const label = `${pad(slotStart.getHours())}:${pad(slotStart.getMinutes())}`;
      // Skip slots that have already started.
      const disabled = slotStart.getTime() <= now.getTime();
      // Count this slot's load (active orders only).
      const load = orders.filter(
        (o) =>
          o.slot === label &&
          o.slotDate === today &&
          (o.status === "pending" || o.status === "preparing" || o.status === "ready")
      ).length;
      out.push({ label, load, disabled, ts: slotStart.getTime(), endTs: slotEnd.getTime() });
    }
    return out;
  }
  const pad = (n) => n.toString().padStart(2, "0");

  // ---------- render cart panel ----------
  function renderPanel(mount, { onCheckout }) {
    const cart = getCart();
    const t = totals(cart);

    mount.innerHTML = "";
    const panel = el("aside", { class: "cart-panel" });

    panel.appendChild(
      el("div", { class: "cart-head" }, [
        el("h3", {}, "Your cart"),
        el("span", { class: "muted tnum" }, `${cart.items.reduce((a, x) => a + x.qty, 0)} items`),
      ])
    );

    if (t.lines.length === 0) {
      panel.appendChild(
        el("div", { class: "empty" }, [
          el("div", { class: "em-title" }, "Cart is empty"),
          el("p", {}, "Add items from the menu to get started."),
        ])
      );
      mount.appendChild(panel);
      return;
    }

    const items = el("div", { class: "cart-items" });
    t.lines.forEach((l) => {
      if (!l.item) return;
      const row = el("div", { class: "cart-item" }, [
        el("div", {}, [
          el("div", { class: "name" }, l.item.name),
          el("div", { class: "price tnum" }, `${Money.fmt(l.item.pricePaise)} × ${l.qty}`),
        ]),
        el("div", { class: "qty" }, [
          el("button", { onClick: () => setQty(l.item.id, l.qty - 1) }, "−"),
          el("span", { class: "n" }, String(l.qty)),
          el("button", { onClick: () => setQty(l.item.id, l.qty + 1) }, "+"),
        ]),
        el("span", { class: "tnum" }, Money.fmt(l.subPaise)),
      ]);
      items.appendChild(row);
    });
    panel.appendChild(items);

    // slot picker
    const slotsWrap = el("div", { class: "col gap-2" }, [
      el("div", { class: "row between" }, [
        el("strong", {}, "Pickup slot"),
        el("span", { class: "muted", style: "font-size:12px" },
          cart.slot ? `Selected ${cart.slot}` : "Choose a slot"
        ),
      ]),
      el("div", { class: "slot-grid" },
        // Show next 12 still-bookable slots so the picker stays compact.
        slots().filter((s) => !s.disabled).slice(0, 12).map((s) =>
          el(
            "button",
            {
              class: `slot ${cart.slot === s.label ? "active" : ""}`,
              disabled: s.disabled,
              onClick: () => {
                const c = getCart();
                c.slot = s.label;
                saveCart(c);
              },
            },
            [s.label, el("span", { class: "meta" }, `${s.load} in queue`)]
          )
        )
      ),
    ]);

    const foot = el("div", { class: "cart-foot" }, [
      slotsWrap,
      el("hr", { class: "hairline" }),
      el("div", { class: "cart-row" }, [el("span", {}, "Subtotal"), el("span", { class: "v tnum" }, Money.fmt(t.subPaise))]),
      el("div", { class: "cart-row" }, [el("span", {}, "Service charge (5%)"), el("span", { class: "v tnum" }, Money.fmt(t.servicePaise))]),
      el("div", { class: "cart-row total" }, [el("span", {}, "Total"), el("span", { class: "v tnum" }, Money.fmt(t.totalPaise))]),
      el("button", {
        class: "btn btn-primary btn-block btn-lg",
        disabled: !cart.slot || t.lines.length === 0,
        onClick: () => onCheckout(t),
      }, "Proceed to payment"),
      el("button", {
        class: "btn btn-ghost btn-sm btn-block",
        onClick: async () => {
          if (await global.CE.UI.confirm("Clear all items from cart?", { okLabel: "Clear", danger: true })) {
            clearCart();
          }
        },
      }, "Clear cart"),
    ]);
    panel.appendChild(foot);
    mount.appendChild(panel);
  }

  // Re-render any mounted panel on cart changes.
  function bindPanelLive(mount, opts) {
    const rerender = () => renderPanel(mount, opts);
    document.addEventListener("cart:change", rerender);
    rerender();
    return () => document.removeEventListener("cart:change", rerender);
  }

  global.CE.Cart = {
    add,
    setQty,
    getCart,
    saveCart,
    clearCart,
    totals,
    slots,
    renderPanel,
    bindPanelLive,
  };
})(window);
