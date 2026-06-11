// menu.js — render the menu grid with filters, search, and stock state.

(function (global) {
  const { Store, Money } = global.CE;
  const { el, $, $$, Fmt } = global.CE.UI;

  // Read with sensible defaults.
  const getMenu = () => Store.get("menu", []);

  // Compute stock state for an item.
  function stockState(item) {
    if (!item.available) return { state: "off", remaining: 0, frac: 0 };
    const remaining = Math.max(0, item.dailyCap - item.soldToday);
    const frac = item.dailyCap > 0 ? remaining / item.dailyCap : 0;
    let state = "ok";
    if (remaining === 0) state = "out";
    else if (frac <= 0.2) state = "low";
    return { state, remaining, frac };
  }

  const CATEGORIES = [
    { id: "all", label: "All" },
    { id: "breakfast", label: "Breakfast" },
    { id: "lunch", label: "Lunch" },
    { id: "snacks", label: "Snacks" },
    { id: "drinks", label: "Drinks" },
  ];

  const DIETS = [
    { id: "all", label: "Any" },
    { id: "veg", label: "Veg" },
    { id: "egg", label: "Egg" },
    { id: "nonveg", label: "Non-veg" },
  ];

  // The view state lives in module scope for simplicity (single instance per page).
  const state = {
    category: "all",
    diet: "all",
    q: "",
  };

  function dietBadge(diet) {
    return el("span", { class: `badge ${diet}` }, [
      el("span", { class: `diet-dot ${diet}` }),
      Fmt.capitalize(diet),
    ]);
  }

  function menuCard(item, { onAdd }) {
    const { state: ss, remaining, frac } = stockState(item);
    const card = el("article", { class: `menu-card ${ss === "out" || ss === "off" ? "unavailable" : ""}` });

    const top = el("div", { class: "top" }, [
      el("div", { class: "col gap-1" }, [
        el("h3", { class: "name" }, item.name),
        el("p", { class: "desc" }, item.desc),
      ]),
      el("span", { class: "price tnum" }, Money.fmt(item.pricePaise)),
    ]);

    const badges = el("div", { class: "row gap-2 wrap" }, [
      dietBadge(item.diet),
      el("span", { class: "badge" }, Fmt.capitalize(item.category)),
    ]);

    const bar = el("div", { class: `stock-bar ${ss}` }, [el("span", { style: `width:${Math.round(frac * 100)}%` })]);

    const stockLine = el("span", { class: `stock-line ${ss}` },
      ss === "off" ? "Unavailable today"
      : ss === "out" ? "Sold out for today"
      : ss === "low" ? `Only ${remaining} left`
      : `${remaining} of ${item.dailyCap} left`
    );

    const addBtn = el(
      "button",
      {
        class: "btn btn-primary btn-sm",
        disabled: ss === "out" || ss === "off",
        onClick: () => onAdd(item),
      },
      ss === "out" || ss === "off" ? "Unavailable" : "Add to cart"
    );

    const meta = el("div", { class: "meta" }, [stockLine, addBtn]);

    card.append(top, badges, bar, meta);
    return card;
  }

  function applyFilters(items) {
    return items.filter((it) => {
      if (state.category !== "all" && it.category !== state.category) return false;
      if (state.diet !== "all" && it.diet !== state.diet) return false;
      if (state.q) {
        const q = state.q.toLowerCase();
        if (!it.name.toLowerCase().includes(q) && !it.desc.toLowerCase().includes(q))
          return false;
      }
      return true;
    });
  }

  function render(container, { onAdd }) {
    container.innerHTML = "";

    // Pay Later gate: a locked account sees the lock screen instead of the menu.
    const user = global.CE.Auth.currentUser();
    const PayLater = global.CE.PayLater;
    if (user && PayLater.isLocked(user.id)) {
      PayLater.renderLockScreen(container, user.id);
      return;
    }

    // section head + rush indicator (lives on menu page).
    const refreshBtn = el(
      "button",
      {
        class: "icon-btn refresh-stock",
        type: "button",
        title: "Refresh stock",
        "aria-label": "Refresh stock",
        onClick: () => {
          global.CE.Seed.randomizeStock();
          renderGrid();
          global.CE.UI.toast("Stock updated", "ok", 1600);
        },
      },
      "↻"
    );

    const head = el("div", { class: "section-head" }, [
      el("div", { class: "row gap-2" }, [
        el("div", {}, [
          el("h1", { class: "display h1" }, "Today's menu"),
          el("p", { class: "sub" }, "Pre-order, pay, and grab your token."),
        ]),
        refreshBtn,
      ]),
      // rush indicator injected by kitchen.js
      el("div", { id: "rush-mount" }),
    ]);

    // search + filters
    const search = el("div", { class: "input-group" }, [
      el("span", { class: "prefix" }, "Search"),
      el("input", {
        type: "search",
        placeholder: "idli, paneer, chai…",
        value: state.q,
        oninput: (e) => {
          state.q = e.target.value;
          renderGrid();
        },
      }),
    ]);

    const catChips = el(
      "div",
      { class: "filter-row" },
      CATEGORIES.map((c) =>
        el(
          "button",
          {
            class: `chip ${state.category === c.id ? "active" : ""}`,
            onClick: () => {
              state.category = c.id;
              renderFilterBar();
              renderGrid();
            },
          },
          c.label
        )
      )
    );

    const dietSeg = el("div", { class: "seg", role: "tablist" },
      DIETS.map((d) =>
        el(
          "button",
          {
            class: state.diet === d.id ? "active" : "",
            onClick: () => {
              state.diet = d.id;
              renderFilterBar();
              renderGrid();
            },
          },
          d.label
        )
      )
    );

    const filterBar = el("div", { class: "filter-bar" }, [
      search,
      el("div", { class: "row gap-3 wrap" }, [catChips, dietSeg]),
    ]);

    const gridMount = el("div", { id: "menu-grid-mount" });

    // Pay Later due-soon warning (shown above the menu when a debt is active).
    const plBanner = user ? PayLater.banner(user.id) : null;
    if (plBanner) container.appendChild(plBanner);
    container.append(head, filterBar, gridMount);

    function renderFilterBar() {
      // Filter state changed — re-render whole page (state is module-scoped so it persists).
      render(container, { onAdd });
    }

    function renderGrid() {
      const items = applyFilters(getMenu());
      gridMount.innerHTML = "";
      if (items.length === 0) {
        gridMount.appendChild(
          el("div", { class: "empty card" }, [
            el("div", { class: "em-title" }, "Nothing matches that"),
            el("p", {}, "Try clearing filters or a different search term."),
          ])
        );
        return;
      }
      const grid = el("div", { class: "menu-grid" });
      items.forEach((it) => grid.appendChild(menuCard(it, { onAdd })));
      gridMount.appendChild(grid);
    }

    renderGrid();

    // Let kitchen.js attach rush indicator after mount.
    if (global.CE.Kitchen) global.CE.Kitchen.mountRush("#rush-mount");
  }

  global.CE.Menu = { render, stockState, CATEGORIES, DIETS };
})(window);
