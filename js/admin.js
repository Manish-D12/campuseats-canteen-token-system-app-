// admin.js — order management, menu editor, status changes.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, $, toast, Fmt, modal } = global.CE.UI;
  const { Tokens, Wallet } = global.CE;

  // ---------- orders table ----------
  function renderOrders(container) {
    container.innerHTML = "";
    Tokens.expireStale();

    const head = el("div", { class: "section-head" }, [
      el("div", {}, [
        el("h1", { class: "display h1" }, "Orders"),
        el("p", { class: "sub" }, "Update status as orders move through the kitchen."),
      ]),
      el("div", { class: "row gap-2" }, [
        global.CE.Kitchen.rushNode(),
      ]),
    ]);

    // Status filter
    const statuses = ["all", "pending", "preparing", "ready", "collected", "expired", "cancelled"];
    let active = "all";
    const filter = el("div", { class: "row gap-2 wrap", style: "margin-bottom: 16px;" },
      statuses.map((s) =>
        el(
          "button",
          {
            class: `chip ${s === active ? "active" : ""}`,
            onClick: (e) => {
              active = s;
              [...filter.children].forEach((c) => c.classList.toggle("active", c.textContent.toLowerCase() === active));
              renderTable();
            },
          },
          s === "all" ? "All" : Fmt.capitalize(s)
        )
      )
    );

    const tableMount = el("div");
    container.append(head, filter, tableMount);

    function renderTable() {
      const today = global.CE.Seed.todayKey();
      const all = Store.get("orders", [])
        .filter((o) => o.slotDate === today || true) // show all; could restrict to today
        .sort((a, b) => b.createdAt - a.createdAt);
      const list = active === "all" ? all : all.filter((o) => o.status === active);

      if (!list.length) {
        tableMount.innerHTML = "";
        tableMount.appendChild(el("div", { class: "empty card" }, [
          el("div", { class: "em-title" }, "No orders here"),
        ]));
        return;
      }

      const users = Store.get("users", []);
      const menu = Store.get("menu", []);

      const wrap = el("div", { class: "table-wrap" });
      const t = el("table", { class: "table" });
      t.innerHTML = `
        <thead>
          <tr>
            <th>Token</th>
            <th>Student</th>
            <th>Items</th>
            <th>Slot</th>
            <th>Total</th>
            <th>Pay</th>
            <th>Status</th>
            <th class="right">Actions</th>
          </tr>
        </thead>
      `;
      const tb = el("tbody");
      list.forEach((o) => {
        const u = users.find((x) => x.id === o.userId);
        const items = o.items
          .map((ci) => {
            const it = menu.find((m) => m.id === ci.id);
            return `${ci.qty}× ${it ? it.name : "(removed)"}`;
          })
          .join(", ");
        const tr = el("tr", {}, [
          el("td", {}, [el("span", { class: "tnum", style: "font-weight:600;" }, o.tokenId.split("-").pop())]),
          el("td", {}, [
            el("div", { style: "font-weight:600;" }, u ? u.name : "—"),
            el("div", { class: "muted", style: "font-size: 12px;" }, u ? `${u.roll} · Sec ${u.section}` : ""),
          ]),
          el("td", { style: "max-width: 320px;" }, items),
          el("td", {}, o.slot),
          el("td", { class: "num right" }, Money.fmt(o.totalPaise)),
          el("td", {}, o.payMethod + (o.payStatus === "due" ? " · due" : "")),
          el("td", {}, [el("span", { class: `badge ${Tokens.statusBadgeClass[o.status]}` }, Tokens.statusLabel[o.status])]),
          el("td", { class: "right" }, actionsFor(o, renderTable)),
        ]);
        tb.appendChild(tr);
      });
      t.appendChild(tb);
      wrap.appendChild(t);
      tableMount.innerHTML = "";
      tableMount.appendChild(wrap);
    }
    renderTable();
  }

  function actionsFor(o, rerender) {
    const grp = el("div", { class: "row gap-1 wrap", style: "justify-content: flex-end;" });
    const advance = (next) => {
      const orders = Store.get("orders", []);
      const i = orders.findIndex((x) => x.id === o.id);
      if (i < 0) return;
      orders[i].status = next;
      const stamp = Date.now();
      if (next === "preparing") orders[i].preparingAt = stamp;
      if (next === "ready") orders[i].readyAt = stamp;
      if (next === "collected") {
        orders[i].collectedAt = stamp;
        if (orders[i].payStatus === "due") orders[i].payStatus = "paid";
      }
      Store.set("orders", orders);
      global.CE.UI.Notif.add(orders[i].userId, `Token ${orders[i].tokenId}: now ${next}.`);
      toast(`Marked ${next}`, "ok");
      rerender();
    };

    if (o.status === "pending") {
      grp.appendChild(el("button", { class: "btn btn-secondary btn-sm", onClick: () => advance("preparing") }, "Start prep"));
    }
    if (o.status === "preparing") {
      grp.appendChild(el("button", { class: "btn btn-primary btn-sm", onClick: () => advance("ready") }, "Mark ready"));
    }
    if (o.status === "ready") {
      grp.appendChild(el("button", { class: "btn btn-primary btn-sm", onClick: () => advance("collected") }, "Collected"));
    }
    if (o.status === "pending" || o.status === "preparing") {
      grp.appendChild(el("button", { class: "btn btn-ghost btn-sm", onClick: () => cancelByAdmin(o, rerender) }, "Cancel"));
    }
    return grp;
  }

  async function cancelByAdmin(o, rerender) {
    const ok = await global.CE.UI.confirm("Cancel this order? Wallet payments are refunded and stock restored.", { okLabel: "Cancel order", danger: true });
    if (!ok) return;
    const orders = Store.get("orders", []);
    const i = orders.findIndex((x) => x.id === o.id);
    if (i < 0) return;
    orders[i].status = "cancelled";
    orders[i].cancelledAt = Date.now();
    Store.set("orders", orders);
    if (o.payMethod === "wallet") Wallet.topUp(o.userId, o.totalPaise);
    // Cancelling a Pay Later order clears its outstanding debt.
    if (o.payMethod === "later") {
      const d = global.CE.PayLater.get(o.userId);
      if (d && d.orderId === o.id) global.CE.PayLater.clear(o.userId);
    }
    const menu = Store.get("menu", []);
    o.items.forEach((ci) => {
      const m = menu.find((x) => x.id === ci.id);
      if (m) m.soldToday = Math.max(0, m.soldToday - ci.qty);
    });
    Store.set("menu", menu);
    global.CE.UI.Notif.add(o.userId, `Token ${o.tokenId} cancelled by canteen.`);
    rerender();
  }

  // ---------- menu editor ----------
  function renderMenuEditor(container) {
    container.innerHTML = "";
    const head = el("div", { class: "section-head" }, [
      el("div", {}, [
        el("h1", { class: "display h1" }, "Menu"),
        el("p", { class: "sub" }, "Edit prices, daily caps, and availability."),
      ]),
      el("button", { class: "btn btn-secondary", onClick: () => resetSold() }, "Reset today's stock"),
    ]);
    container.appendChild(head);

    const menu = Store.get("menu", []);
    const cats = ["breakfast", "lunch", "snacks", "drinks"];
    cats.forEach((cat) => {
      const items = menu.filter((m) => m.category === cat);
      if (!items.length) return;
      const section = el("div", { class: "card", style: "padding: 0; margin-bottom: 16px;" }, [
        el("div", { style: "padding: 16px 20px; border-bottom: 1px solid var(--line); display: flex; align-items: baseline; justify-content: space-between;" }, [
          el("h3", { class: "display h3" }, Fmt.capitalize(cat)),
          el("span", { class: "muted", style: "font-size:12px;" }, `${items.length} items`),
        ]),
        el("div", {}, [
          // header row
          el("div", { class: "admin-item-row", style: "background: var(--surface-2); font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted);" }, [
            el("span", {}, "Name"),
            el("span", {}, "Price (₹)"),
            el("span", {}, "Daily cap"),
            el("span", {}, "Sold today"),
            el("span", {}, "Available"),
          ]),
          ...items.map((it) => itemRow(it)),
        ]),
      ]);
      container.appendChild(section);
    });
  }

  function itemRow(item) {
    const row = el("div", { class: "admin-item-row" }, [
      el("div", { class: "nm" }, [
        item.name,
        el("div", { class: "muted", style: "font-size: 12px; font-weight: 400; margin-top: 2px;" }, item.desc),
      ]),
      el("input", {
        class: "input",
        type: "number", step: "1", min: "0",
        value: Money.toRupees(item.pricePaise),
        onChange: (e) => updateItem(item.id, { pricePaise: Money.fromRupees(e.target.value || 0) }),
      }),
      el("input", {
        class: "input",
        type: "number", min: "0",
        value: item.dailyCap,
        onChange: (e) => updateItem(item.id, { dailyCap: Number(e.target.value) || 0 }),
      }),
      el("input", {
        class: "input",
        type: "number", min: "0",
        value: item.soldToday,
        onChange: (e) => updateItem(item.id, { soldToday: Math.max(0, Number(e.target.value) || 0) }),
      }),
      el("label", { class: "check" }, [
        el("input", {
          type: "checkbox",
          checked: item.available,
          onChange: (e) => updateItem(item.id, { available: e.target.checked }),
        }),
        item.available ? "On" : "Off",
      ]),
    ]);
    return row;
  }

  function updateItem(id, patch) {
    const menu = Store.get("menu", []);
    const i = menu.findIndex((m) => m.id === id);
    if (i < 0) return;
    menu[i] = { ...menu[i], ...patch };
    Store.set("menu", menu);
    toast("Saved", "ok", 1200);
  }

  async function resetSold() {
    const ok = await global.CE.UI.confirm("Reset 'sold today' counters back to 0 for all items?");
    if (!ok) return;
    const menu = Store.get("menu", []);
    menu.forEach((m) => (m.soldToday = 0));
    Store.set("menu", menu);
    toast("Stock counters reset", "ok");
    renderMenuEditor(document.querySelector("#admin-mount"));
  }

  // ---------- Pay Later debts ----------
  function renderDebts(container) {
    container.innerHTML = "";
    const PayLater = global.CE.PayLater;

    const head = el("div", { class: "section-head" }, [
      el("div", {}, [
        el("h1", { class: "display h1" }, "Pay Later debts"),
        el("p", { class: "sub" }, "Students with an outstanding Pay Later balance."),
      ]),
    ]);
    container.appendChild(head);

    const debtors = Store.get("users", []).filter((u) => u.payLater);
    if (!debtors.length) {
      container.appendChild(el("div", { class: "empty card" }, [
        el("div", { class: "em-title" }, "No active Pay Later debts"),
        el("p", {}, "Everyone is settled up."),
      ]));
      return;
    }

    const wrap = el("div", { class: "table-wrap" });
    const table = el("table", { class: "table" });
    table.innerHTML = `
      <thead>
        <tr>
          <th>Student</th>
          <th>Amount</th>
          <th>Due date</th>
          <th>Days left</th>
          <th class="right">Actions</th>
        </tr>
      </thead>
    `;
    const tb = el("tbody");
    debtors.forEach((u) => {
      const d = u.payLater;
      const days = PayLater.daysRemaining(u.id);
      const overdue = days <= 0;
      const tr = el("tr", {}, [
        el("td", {}, [
          el("div", { style: "font-weight:600;" }, u.name),
          el("div", { class: "muted", style: "font-size: 12px;" }, `${u.roll} · Sec ${u.section}`),
        ]),
        el("td", { class: "num right" }, Money.fmt(d.amountPaise)),
        el("td", {}, `${Fmt.date(d.dueAt)} · ${Fmt.clock(d.dueAt)}`),
        el("td", {}, [
          el("span", { class: `badge ${overdue ? "danger" : "warn"}` },
            overdue ? "Overdue · locked" : `${days} day${days === 1 ? "" : "s"}`),
        ]),
        el("td", { class: "right" }, [
          el("button", { class: "btn btn-secondary btn-sm", onClick: () => clearDebtByAdmin(u, container) }, "Mark paid"),
        ]),
      ]);
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    wrap.appendChild(table);
    container.appendChild(wrap);
  }

  async function clearDebtByAdmin(u, container) {
    const ok = await global.CE.UI.confirm(
      `Mark ${u.name}'s Pay Later debt of ${Money.fmt(u.payLater.amountPaise)} as paid (cash at counter)?`,
      { okLabel: "Mark paid" }
    );
    if (!ok) return;
    global.CE.PayLater.clear(u.id);
    global.CE.UI.Notif.add(u.id, "Pay Later debt cleared at the counter. Account unlocked.");
    toast("Debt cleared", "ok");
    renderDebts(container);
  }

  global.CE.Admin = { renderOrders, renderMenuEditor, renderDebts };
})(window);
