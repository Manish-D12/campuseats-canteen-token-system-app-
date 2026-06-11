// storage.js — localStorage wrapper with namespacing + JSON parsing.
// All keys live under `campuseats:*`. One module owns reads/writes so
// other modules don't accidentally diverge on key names.

(function (global) {
  const PREFIX = "campuseats:";

  const Store = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(PREFIX + key);
        if (raw === null) return fallback;
        return JSON.parse(raw);
      } catch (e) {
        console.warn("[storage] parse failed for", key, e);
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (e) {
        console.error("[storage] write failed for", key, e);
      }
    },
    remove(key) {
      localStorage.removeItem(PREFIX + key);
    },
    // List + clear-all are useful in dev / a "reset demo" button.
    keys() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
      }
      return out;
    },
    clearAll() {
      this.keys().forEach((k) => this.remove(k));
    },
  };

  // Money is stored in paise (integer) to avoid float math.
  // Helpers used in views.
  const Money = {
    toRupees(paise) {
      const r = (Math.round(paise) / 100).toFixed(2);
      // Strip trailing .00 when integer rupees — feels cleaner on cards.
      return r.endsWith(".00") ? r.slice(0, -3) : r;
    },
    fmt(paise) {
      return "₹" + Money.toRupees(paise);
    },
    fromRupees(rupees) {
      return Math.round(Number(rupees) * 100);
    },
  };

  global.CE = global.CE || {};
  global.CE.Store = Store;
  global.CE.Money = Money;
  global.CE.SCHEMA_VERSION = 2;
})(window);
