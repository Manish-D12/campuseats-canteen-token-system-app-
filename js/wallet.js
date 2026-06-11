// wallet.js — campus wallet balance + top-up. Stored on the user record.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, toast, modal, Fmt } = global.CE.UI;
  const { Auth } = global.CE;

  function balance(userId) {
    const u = Store.get("users", []).find((x) => x.id === userId);
    return u?.walletPaise || 0;
  }

  function topUp(userId, paise) {
    const users = Store.get("users", []);
    const u = users.find((x) => x.id === userId);
    if (!u) return false;
    u.walletPaise = (u.walletPaise || 0) + paise;
    Store.set("users", users);
    return true;
  }

  function deduct(userId, paise) {
    const users = Store.get("users", []);
    const u = users.find((x) => x.id === userId);
    if (!u) return false;
    if ((u.walletPaise || 0) < paise) return false;
    u.walletPaise -= paise;
    Store.set("users", users);
    return true;
  }

  // Render wallet page.
  function render(container) {
    const user = Auth.currentUser();
    container.innerHTML = "";

    const head = el("div", { class: "section-head" }, [
      el("div", {}, [
        el("h1", { class: "display h1" }, "Campus wallet"),
        el("p", { class: "sub" }, "Load funds once, pay instantly at the counter."),
      ]),
    ]);

    const card = el("div", { class: "card" }, [
      el("div", { class: "row between gap-4 wrap" }, [
        el("div", { class: "col gap-1" }, [
          el("span", { class: "muted", style: "text-transform:uppercase;font-size:12px;letter-spacing:0.08em;" }, "Available balance"),
          el("span", { class: "display", style: "font-size:46px; line-height:1;" }, Money.fmt(balance(user.id))),
        ]),
      ]),
    ]);

    const addMoney = buildAddMoney(container);
    const plBanner = global.CE.PayLater.banner(user.id);
    const debtCard = buildDebtCard(container);

    const tips = el("div", { class: "card" }, [
      el("h3", { class: "display h3", style: "margin-bottom: 12px;" }, "How the wallet works"),
      el("ul", { style: "padding-left: 20px; color: var(--muted); line-height: 1.8;" }, [
        el("li", { html: "Top up via UPI or card — funds are credited <b>instantly</b>." }),
        el("li", { html: "At checkout, choose <b>Campus Wallet</b> to pay in one tap." }),
        el("li", { html: "Cancelled or expired orders are auto-refunded to the wallet." }),
        el("li", { html: "Wallet balance does not expire." }),
      ]),
    ]);

    // Recent wallet activity — derived from orders + topUp notif log.
    const activity = el("div", { class: "card" }, [
      el("h3", { class: "display h3", style: "margin-bottom: 12px;" }, "Recent activity"),
      activityList(user.id),
    ]);

    container.append(head);
    if (plBanner) container.append(plBanner);
    container.append(card, el("div", { style: "height: 16px;" }));
    if (debtCard) container.append(debtCard, el("div", { style: "height: 16px;" }));
    container.append(addMoney, el("div", { style: "height: 16px;" }), tips, el("div", { style: "height: 16px;" }), activity);
  }

  // "Clear Pay Later Debt" card — only present when the student owes.
  function buildDebtCard(container) {
    const PayLater = global.CE.PayLater;
    const user = Auth.currentUser();
    const debt = PayLater.get(user.id);
    if (!debt) return null;

    const days = PayLater.daysRemaining(user.id);
    const overdue = days <= 0;

    return el("div", { class: "card" }, [
      el("div", { class: "row between gap-4 wrap" }, [
        el("div", { class: "col gap-1" }, [
          el("h3", { class: "display h3" }, "Pay Later debt"),
          el("span", { class: "muted" },
            overdue
              ? `Outstanding ${Money.fmt(debt.amountPaise)} · overdue — account locked`
              : `Outstanding ${Money.fmt(debt.amountPaise)} · due in ${days} day${days === 1 ? "" : "s"}`),
        ]),
        el("button", { class: "btn btn-primary", onClick: () => clearPayLaterDebt(container) }, "Clear Pay Later Debt"),
      ]),
    ]);
  }

  function clearPayLaterDebt(container) {
    const PayLater = global.CE.PayLater;
    const user = Auth.currentUser();
    const debt = PayLater.get(user.id);
    if (!debt) return;
    if (balance(user.id) < debt.amountPaise) {
      toast("Insufficient wallet balance — top up first", "warn");
      return;
    }
    deduct(user.id, debt.amountPaise);
    PayLater.clear(user.id);
    global.CE.UI.Notif.add(user.id, `Pay Later debt of ${Money.fmt(debt.amountPaise)} cleared. Account unlocked.`);
    toast(`Pay Later debt of ${Money.fmt(debt.amountPaise)} cleared`, "ok");
    render(container);
  }

  // Preset top-up amounts (in paise): ₹100, ₹200, ₹500, ₹1000.
  const PRESETS = [10000, 20000, 50000, 100000];

  // "Add money" card with preset tiles + a custom amount input.
  function buildAddMoney(container) {
    const presetTiles = PRESETS.map((v) =>
      el("button", { class: "pay-opt", onClick: () => openUpiPayment(container, v) }, [
        el("div", { class: "label" }, Money.fmt(v)),
        el("div", { class: "meta" }, v === 20000 ? "Popular" : v === 100000 ? "Best value" : "Top up"),
      ])
    );

    const customInput = el("input", {
      class: "input",
      type: "number",
      min: "1",
      placeholder: "e.g. 250",
    });

    const customRow = el("div", { class: "row gap-3 wrap", style: "margin-top: 16px; align-items: flex-end;" }, [
      el("div", { class: "field", style: "flex: 1; min-width: 180px;" }, [
        el("label", {}, "Or enter a custom amount (₹)"),
        customInput,
      ]),
      el("button", {
        class: "btn btn-primary",
        onClick: () => {
          const paise = Money.fromRupees(customInput.value || 0);
          if (paise <= 0) { toast("Enter a valid amount", "warn"); return; }
          openUpiPayment(container, paise);
        },
      }, "Add money"),
    ]);

    return el("div", { class: "card" }, [
      el("h3", { class: "display h3", style: "margin-bottom: 4px;" }, "Add money"),
      el("p", { class: "muted", style: "margin-bottom: 16px;" }, "Load your wallet instantly via UPI."),
      el("div", { class: "pay-options" }, presetTiles),
      customRow,
    ]);
  }

  // Mock UPI payment screen — confirms and credits the wallet.
  function openUpiPayment(container, paise) {
    const screen = el("div", { class: "col gap-4" }, [
      el("div", {
        style: "border:1px solid var(--line-strong); border-radius: var(--r-md); padding: 24px; text-align:center; background: var(--surface);",
      }, [
        el("div", { class: "muted", style: "text-transform:uppercase; font-size:11px; letter-spacing:0.1em;" }, "Paying to"),
        el("div", { style: "font-weight:600; font-size:18px; margin-top:6px;" }, "campuseats@upi"),
        el("div", { class: "muted", style: "font-size:12px; margin-top:2px;" }, "CampusEats Canteen"),
        el("hr", { class: "hairline", style: "margin:16px 0;" }),
        el("div", { class: "muted", style: "font-size:12px;" }, "Amount"),
        el("div", { class: "display", style: "font-size:40px; line-height:1.1;" }, Money.fmt(paise)),
      ]),
      el("p", { class: "muted", style: "font-size:12px; text-align:center;" }, "Demo UPI screen — no real payment is processed."),
    ]);

    modal({
      title: "UPI payment",
      body: screen,
      actions: [
        { label: "Cancel", onClick: (close) => close() },
        {
          label: "Confirm Payment",
          variant: "btn-primary",
          onClick: (close) => {
            const user = Auth.currentUser();
            topUp(user.id, paise);
            global.CE.UI.Notif.add(user.id, `Wallet topped up by ${Money.fmt(paise)}.`);
            close();
            toast(`${Money.fmt(paise)} added to wallet`, "ok");
            render(container);
          },
        },
      ],
    });
  }

  function activityList(userId) {
    const orders = Store.get("orders", []).filter((o) => o.userId === userId).slice(-10).reverse();
    if (orders.length === 0) {
      return el("p", { class: "muted" }, "No transactions yet.");
    }
    const list = el("div", { class: "col gap-2" });
    orders.forEach((o) => {
      const sign = o.payMethod === "wallet" ? "−" : "+";
      const isRefund = o.status === "expired" || o.status === "cancelled";
      const lineCount = o.items.reduce((a, x) => a + x.qty, 0);
      const row = el("div", { class: "row between", style: "padding: 8px 0; border-bottom: 1px solid var(--line);" }, [
        el("div", {}, [
          el("div", { style: "font-weight:600; font-size:14px;" },
            isRefund ? `Refund — ${o.tokenId}` : `${o.tokenId} — ${lineCount} item${lineCount > 1 ? "s" : ""}`),
          el("div", { class: "muted", style: "font-size:12px;" },
            `${Fmt.date(o.createdAt)} · ${Fmt.clock(o.createdAt)} · via ${o.payMethod}`),
        ]),
        el("span", { class: "tnum", style: `font-weight:600; color: ${isRefund ? "var(--ok)" : "var(--ink)"};` },
          (isRefund ? "+" : (o.payMethod === "wallet" ? "−" : "")) + Money.fmt(o.totalPaise)),
      ]);
      list.appendChild(row);
    });
    return list;
  }

  global.CE.Wallet = { balance, topUp, deduct, render };
})(window);
