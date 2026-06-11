// paylater.js — "Pay Later" micro-credit: eligibility, debt tracking, lock + banners.
// Debt lives on the user record under `payLater`: { amountPaise, orderId, createdAt, dueAt }.
// At most one active debt per student; orders over the limit aren't eligible.

(function (global) {
  const { Store, Money } = global.CE;
  const { el } = global.CE.UI;

  const LIMIT_PAISE = 5000;            // ₹50 — max order total eligible for Pay Later
  const TERM_DAYS = 3;                 // days to settle before the account locks
  const DAY_MS = 24 * 60 * 60 * 1000;

  function get(userId) {
    const u = Store.get("users", []).find((x) => x.id === userId);
    return (u && u.payLater) || null;
  }

  function hasActive(userId) {
    return !!get(userId);
  }

  // ms until due — negative once overdue. null when no debt.
  function msRemaining(userId) {
    const d = get(userId);
    return d ? d.dueAt - Date.now() : null;
  }

  // Whole days until due (3 at creation, counts down). null when no debt.
  function daysRemaining(userId) {
    const ms = msRemaining(userId);
    return ms == null ? null : Math.ceil(ms / DAY_MS);
  }

  // Locked once the 3-day term is reached or passed and the debt is unpaid.
  function isLocked(userId) {
    const ms = msRemaining(userId);
    return ms != null && ms <= 0;
  }

  // Whether an order of `totalPaise` may use Pay Later. { ok, reason }.
  function eligibility(totalPaise, userId) {
    if (hasActive(userId)) return { ok: false, reason: "You already have an active Pay Later debt" };
    if (totalPaise > LIMIT_PAISE) return { ok: false, reason: "Only available for orders under ₹50" };
    return { ok: true, reason: "" };
  }

  function create(userId, amountPaise, orderId) {
    const users = Store.get("users", []);
    const i = users.findIndex((u) => u.id === userId);
    if (i < 0) return false;
    const now = Date.now();
    users[i].payLater = {
      amountPaise,
      orderId: orderId || null,
      createdAt: now,
      dueAt: now + TERM_DAYS * DAY_MS,
    };
    Store.set("users", users);
    return true;
  }

  function clear(userId) {
    const users = Store.get("users", []);
    const i = users.findIndex((u) => u.id === userId);
    if (i < 0) return false;
    delete users[i].payLater;
    Store.set("users", users);
    return true;
  }

  // Warning banner for menu/wallet pages — null when there's no debt.
  function banner(userId) {
    const d = get(userId);
    if (!d) return null;
    const days = daysRemaining(userId);
    const overdue = days <= 0;
    const text = overdue
      ? `Pay Later overdue — outstanding ${Money.fmt(d.amountPaise)}. Clear it to unlock ordering.`
      : `Pay Later due in ${days} day${days === 1 ? "" : "s"} — outstanding ${Money.fmt(d.amountPaise)}.`;
    return el("div", { class: `pl-banner ${overdue ? "overdue" : ""}` }, [
      el("span", { class: "pl-banner-ico" }, overdue ? "⚠" : "⏳"),
      el("span", {}, text),
    ]);
  }

  // Full-page lock shown instead of the menu once the account is locked.
  function renderLockScreen(container, userId) {
    const d = get(userId);
    container.innerHTML = "";
    container.appendChild(
      el("div", { class: "card lock-screen" }, [
        el("div", { class: "lock-ico" }, "🔒"),
        el("h1", { class: "display h1" }, "Account locked"),
        el("p", { class: "sub", style: "max-width: 42ch; margin: 8px auto 0;" },
          `Outstanding Pay Later balance of ${Money.fmt(d ? d.amountPaise : 0)}. Pay now to unlock.`),
        el("a", { class: "btn btn-primary btn-lg", href: "#/wallet", style: "margin-top: 20px;" }, "Pay now to unlock"),
      ])
    );
  }

  global.CE.PayLater = {
    LIMIT_PAISE, TERM_DAYS,
    get, hasActive, daysRemaining, isLocked, eligibility, create, clear, banner, renderLockScreen,
  };
})(window);
