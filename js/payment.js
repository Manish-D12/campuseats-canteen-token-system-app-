// payment.js — checkout flow: pick method, mock confirm, place order, mint token.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, modal, toast } = global.CE.UI;
  const { Auth, Wallet, Tokens, Cart } = global.CE;

  // Mock UPI ID for the demo confirmation step.
  const VPA = "campuseats@oksbi";

  function openCheckout(container) {
    const cart = Cart.getCart();
    if (!cart.items.length) return toast("Cart is empty", "warn");
    if (!cart.slot) return toast("Pick a pickup slot first", "warn");

    const t = Cart.totals(cart);
    const user = Auth.currentUser();
    let chosenMethod = "wallet"; // default

    const PayLater = global.CE.PayLater;

    const renderOptions = () => {
      const wb = Wallet.balance(user.id);
      const plElig = PayLater.eligibility(t.totalPaise, user.id);
      const opts = el("div", { class: "pay-options" });
      [
        { id: "wallet", label: "Campus Wallet", meta: wb < t.totalPaise ? `Balance ${Money.fmt(wb)} · insufficient` : `Balance ${Money.fmt(wb)}`, disabled: wb < t.totalPaise },
        { id: "upi", label: "UPI", meta: VPA, disabled: false },
        { id: "cash", label: "Cash at counter", meta: "Pay when collecting", disabled: false },
        { id: "later", label: plElig.ok ? "Pay Later" : "Pay Later 🔒", meta: plElig.ok ? "Settle within 3 days" : plElig.reason, disabled: !plElig.ok, title: plElig.ok ? "" : plElig.reason },
      ].forEach((o) => {
        const btn = el(
          "button",
          {
            class: `pay-opt ${chosenMethod === o.id ? "active" : ""}`,
            disabled: o.disabled,
            title: o.title || "",
            onClick: () => {
              chosenMethod = o.id;
              redraw();
            },
          },
          [
            el("div", { class: "label" }, o.label),
            el("div", { class: "meta" }, o.meta),
          ]
        );
        opts.appendChild(btn);
      });
      return opts;
    };

    // Warning shown only when Pay Later is the selected method.
    const renderLaterWarning = () =>
      chosenMethod === "later"
        ? el("div", { class: "pl-warn" }, "You have 3 days to pay. Non-payment locks your account.")
        : null;

    const summary = el("div", { class: "col gap-1", style: "margin-bottom: 16px;" }, [
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Items"), el("span", { class: "tnum" }, String(cart.items.reduce((a, x) => a + x.qty, 0)))]),
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Pickup slot"), el("span", {}, cart.slot)]),
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Subtotal"), el("span", { class: "tnum" }, Money.fmt(t.subPaise))]),
      el("div", { class: "row between" }, [el("span", { class: "muted" }, "Service (5%)"), el("span", { class: "tnum" }, Money.fmt(t.servicePaise))]),
      el("div", { class: "row between", style: "padding-top: 8px; border-top: 1px dashed var(--line-strong); font-weight:700;" },
        [el("span", {}, "Total"), el("span", { class: "tnum" }, Money.fmt(t.totalPaise))]),
    ]);

    const optsMount = el("div");
    const warnMount = el("div");
    const body = el("div", { class: "col gap-4" }, [
      summary,
      el("h3", { class: "display h3" }, "Payment method"),
      optsMount,
      warnMount,
      el("p", { class: "muted", style: "font-size:12px;" }, "This is a mock checkout. UPI/cash flows show a confirmation step only."),
    ]);

    const m = modal({
      title: "Checkout",
      body,
      actions: [
        { label: "Back", onClick: (close) => close() },
        { label: "Pay & book token", variant: "btn-primary",
          onClick: (close) => proceed(close, chosenMethod, t, cart, container) },
      ],
    });

    const redraw = () => {
      optsMount.innerHTML = "";
      optsMount.appendChild(renderOptions());
      warnMount.innerHTML = "";
      const w = renderLaterWarning();
      if (w) warnMount.appendChild(w);
    };
    redraw();
  }

  function proceed(closeModal, method, t, cart, container) {
    const user = Auth.currentUser();
    if (method === "wallet") {
      if (!Wallet.deduct(user.id, t.totalPaise)) {
        toast("Wallet balance too low", "warn");
        return;
      }
      finalize(user, method, t, cart, closeModal, container);
    } else if (method === "upi") {
      // Show fake confirm step.
      closeModal();
      mockUpiConfirm(() => finalize(user, method, t, cart, () => {}, container));
    } else if (method === "later") {
      // Re-check eligibility at confirm time, then place on credit.
      const elig = global.CE.PayLater.eligibility(t.totalPaise, user.id);
      if (!elig.ok) { toast(elig.reason, "warn"); return; }
      finalize(user, method, t, cart, closeModal, container);
    } else {
      // cash — just confirm and place.
      finalize(user, method, t, cart, closeModal, container);
    }
  }

  function mockUpiConfirm(onDone) {
    const body = el("div", { class: "col gap-4", style: "text-align:center;" }, [
      el("div", { class: "display", style: "font-size: 22px;" }, "Open your UPI app"),
      el("p", { class: "muted" }, "Send to:"),
      el("div", { class: "mono", style: "font-size: 18px; font-weight: 600;" }, VPA),
      el("p", { class: "muted", style: "font-size: 12px;" }, "(Demo — we'll auto-confirm in a moment.)"),
    ]);
    const m = modal({
      title: "UPI payment",
      body,
      actions: [
        { label: "Cancel", onClick: (close) => close() },
        { label: "I have paid", variant: "btn-primary",
          onClick: (close) => { close(); onDone(); } },
      ],
    });
  }

  function finalize(user, method, t, cart, closeModal, container) {
    // Build slot timestamps for expiry calc.
    const slots = Cart.slots();
    const s = slots.find((x) => x.label === cart.slot);
    const slotStartTs = s?.ts || Date.now();
    const slotEndTs = s?.endTs || (Date.now() + 15 * 60000);

    const tokenId = Tokens.makeTokenId();
    const order = {
      id: "o_" + Math.random().toString(36).slice(2, 10),
      userId: user.id,
      tokenId,
      items: cart.items.map((x) => ({ ...x })),
      slot: cart.slot,
      slotDate: global.CE.Seed.todayKey(),
      slotStartTs,
      slotEndTs,
      totalPaise: t.totalPaise,
      subPaise: t.subPaise,
      servicePaise: t.servicePaise,
      payMethod: method,
      payStatus: (method === "cash" || method === "later") ? "due" : "paid",
      status: "pending", // pending → preparing → ready → collected
      createdAt: Date.now(),
    };

    // Pay Later places the order on credit — record the 3-day debt.
    if (method === "later") {
      global.CE.PayLater.create(user.id, t.totalPaise, order.id);
      global.CE.UI.Notif.add(user.id, `Pay Later: ${Money.fmt(t.totalPaise)} due in 3 days.`);
    }

    // Decrement stock per item.
    const menu = Store.get("menu", []);
    order.items.forEach((ci) => {
      const m = menu.find((x) => x.id === ci.id);
      if (m) m.soldToday = (m.soldToday || 0) + ci.qty;
    });
    Store.set("menu", menu);

    const orders = Store.get("orders", []);
    orders.push(order);
    Store.set("orders", orders);

    // Token index for O(1) lookup later.
    const idx = Store.get("tokens", {});
    idx[tokenId] = order.id;
    Store.set("tokens", idx);

    // Clear cart, notify, close modal, jump to confirmation view.
    Cart.clearCart();
    global.CE.UI.Notif.add(user.id, `Token ${tokenId} booked for ${order.slot}.`);
    closeModal();
    toast("Token booked!", "ok");
    // One-shot flag so the token screen celebrates only this fresh order.
    global.CE._celebrateOrderId = order.id;
    // Route to the token detail view via hash router.
    location.hash = `#/order/${order.id}`;
  }

  global.CE.Payment = { openCheckout };
})(window);
