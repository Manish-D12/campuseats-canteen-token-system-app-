// ui.js — toast, modal, notification center, theme toggle, DOM helpers.

(function (global) {
  const { Store } = global.CE;

  // ---------- tiny DOM helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "html") node.innerHTML = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (k === "dataset") {
        Object.assign(node.dataset, v);
      } else if (v === true) node.setAttribute(k, "");
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    (Array.isArray(children) ? children : [children]).forEach((c) => {
      if (c == null || c === false) return;
      if (typeof c === "string" || typeof c === "number") node.appendChild(document.createTextNode(String(c)));
      else node.appendChild(c);
    });
    return node;
  }

  // ---------- theme ----------
  const Theme = {
    apply(name) {
      document.documentElement.setAttribute("data-theme", name);
      const s = Store.get("settings", {});
      s.theme = name;
      Store.set("settings", s);
    },
    init() {
      const s = Store.get("settings", { theme: "light" });
      document.documentElement.setAttribute("data-theme", s.theme || "light");
    },
    toggle() {
      const cur = document.documentElement.getAttribute("data-theme") || "light";
      this.apply(cur === "light" ? "dark" : "light");
    },
  };

  // ---------- toast ----------
  function ensureToastHost() {
    let host = document.querySelector(".toast-host");
    if (!host) {
      host = el("div", { class: "toast-host", "aria-live": "polite" });
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(msg, kind = "info", ms = 3200) {
    const host = ensureToastHost();
    const t = el("div", { class: `toast ${kind}` }, msg);
    host.appendChild(t);
    // Force reflow then add `show` so transition fires.
    void t.offsetWidth;
    t.classList.add("show");
    setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => t.remove(), 220);
    }, ms);
  }

  // ---------- modal ----------
  function modal({ title, body, actions = [], onClose }) {
    const backdrop = el("div", { class: "modal-backdrop" });
    const close = () => {
      backdrop.remove();
      onClose && onClose();
    };
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });

    const head = el("div", { class: "modal-head" }, [
      el("h3", { class: "display h3" }, title || ""),
      el(
        "button",
        { class: "icon-btn", "aria-label": "Close", onClick: close },
        "✕"
      ),
    ]);
    const bodyEl = el("div", { class: "modal-body" });
    if (typeof body === "string") bodyEl.innerHTML = body;
    else if (body instanceof Node) bodyEl.appendChild(body);

    const foot = el("div", { class: "modal-foot" });
    actions.forEach((a) => {
      const b = el(
        "button",
        { class: `btn ${a.variant || "btn-secondary"}`, onClick: () => a.onClick(close) },
        a.label
      );
      foot.appendChild(b);
    });

    const m = el("div", { class: "modal", role: "dialog", "aria-modal": "true" }, [
      head,
      bodyEl,
      actions.length ? foot : null,
    ]);
    backdrop.appendChild(m);
    document.body.appendChild(backdrop);
    return { close, root: m };
  }

  function confirm(msg, { okLabel = "Confirm", danger = false } = {}) {
    return new Promise((resolve) => {
      modal({
        title: "Confirm",
        body: el("p", {}, msg),
        actions: [
          { label: "Cancel", onClick: (close) => { close(); resolve(false); } },
          { label: okLabel, variant: danger ? "btn-danger" : "btn-primary",
            onClick: (close) => { close(); resolve(true); } },
        ],
      });
    });
  }

  // ---------- notifications ----------
  const Notif = {
    add(userId, text) {
      const list = Store.get("notifs", []);
      list.unshift({
        id: "n_" + Math.random().toString(36).slice(2, 9),
        userId,
        text,
        ts: Date.now(),
        read: false,
      });
      // Keep latest 60 per user; keeps storage bounded.
      Store.set("notifs", list.slice(0, 200));
    },
    forUser(userId) {
      return Store.get("notifs", []).filter((n) => n.userId === userId);
    },
    unreadCount(userId) {
      return this.forUser(userId).filter((n) => !n.read).length;
    },
    markAllRead(userId) {
      const list = Store.get("notifs", []);
      list.forEach((n) => { if (n.userId === userId) n.read = true; });
      Store.set("notifs", list);
    },
    clearForUser(userId) {
      const remaining = Store.get("notifs", []).filter((n) => n.userId !== userId);
      Store.set("notifs", remaining);
    },
  };

  // Format helpers used in views.
  const Fmt = {
    timeAgo(ts) {
      const diff = Date.now() - ts;
      const m = Math.floor(diff / 60000);
      if (m < 1) return "just now";
      if (m < 60) return `${m}m ago`;
      const h = Math.floor(m / 60);
      if (h < 24) return `${h}h ago`;
      const d = Math.floor(h / 24);
      return `${d}d ago`;
    },
    clock(ts) {
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    },
    date(ts) {
      const d = new Date(ts);
      return d.toLocaleDateString([], { day: "2-digit", month: "short" });
    },
    capitalize(s) {
      return s ? s[0].toUpperCase() + s.slice(1) : s;
    },
  };

  global.CE.UI = { el, $, $$, toast, modal, confirm, Theme, Notif, Fmt };
})(window);
