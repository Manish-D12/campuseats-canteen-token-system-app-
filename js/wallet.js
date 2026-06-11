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
        el("button", { class: "btn btn-primary btn-lg", onClick: () => openTopUp(container) }, "Top up"),
      ]),
    ]);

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

    container.append(head, card, el("div", { style: "height: 16px;" }), tips, el("div", { style: "height: 16px;" }), activity);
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

  function openTopUp(container) {
    let chosen = 20000;
    const tile = (val) =>
      el("button", {
        class: "pay-opt",
        dataset: { val },
        onClick: (e) => {
          chosen = val;
          document.querySelectorAll(".topup-tile").forEach((x) => x.classList.remove("active"));
          e.currentTarget.classList.add("active");
        },
      }, [
        el("div", { class: "label" }, Money.fmt(val)),
        el("div", { class: "meta" }, val === 20000 ? "Popular" : val >= 50000 ? "Best value" : ""),
      ]);

    // Add the marker class so click handler matches selector.
    const tiles = [10000, 20000, 50000, 100000].map((v) => {
      const t = tile(v);
      t.classList.add("topup-tile");
      if (v === chosen) t.classList.add("active");
      return t;
    });

    const customField = el("div", { class: "field" }, [
      el("label", {}, "Or enter custom amount (₹)"),
      el("input", {
        class: "input",
        type: "number",
        min: "10",
        placeholder: "e.g. 250",
        oninput: (e) => {
          const v = Money.fromRupees(e.target.value || 0);
          if (v > 0) {
            chosen = v;
            document.querySelectorAll(".topup-tile").forEach((x) => x.classList.remove("active"));
          }
        },
      }),
    ]);

    const body = el("div", { class: "col gap-4" }, [
      el("p", { class: "muted" }, "Select an amount to add to your wallet."),
      el("div", { class: "pay-options" }, tiles),
      customField,
      el("p", { class: "muted", style: "font-size:12px;" }, "This is a demo. No real payment is processed."),
    ]);

    modal({
      title: "Top up wallet",
      body,
      actions: [
        { label: "Cancel", onClick: (close) => close() },
        {
          label: "Confirm top-up",
          variant: "btn-primary",
          onClick: (close) => {
            const user = Auth.currentUser();
            if (chosen <= 0) { toast("Enter a valid amount", "warn"); return; }
            topUp(user.id, chosen);
            global.CE.UI.Notif.add(user.id, `Wallet topped up by ${Money.fmt(chosen)}.`);
            close();
            toast(`Added ${Money.fmt(chosen)} to wallet`, "ok");
            render(container);
          },
        },
      ],
    });
  }

  global.CE.Wallet = { balance, topUp, deduct, render };
})(window);
