// tokens.js — token ID generation, QR rendering, expiry, status helpers.

(function (global) {
  const { Store } = global.CE;
  const { el } = global.CE.UI;

  // Format: TKN-YYYYMMDD-XXXX (4-digit suffix from incrementing counter).
  function makeTokenId() {
    const today = global.CE.Seed.todayKey().replace(/-/g, "");
    const idx = (Store.get("meta", {}).tokenSeq || 0) + 1;
    const meta = Store.get("meta", {});
    meta.tokenSeq = idx;
    Store.set("meta", meta);
    return `TKN-${today}-${idx.toString().padStart(4, "0")}`;
  }

  // Render a QR into a container. Uses qrcode-generator (qrcode.js) from CDN.
  // We render as an SVG so it scales cleanly and can be downloaded.
  function renderQR(mount, text, size = 160) {
    mount.innerHTML = "";
    if (typeof qrcode !== "function") {
      mount.appendChild(el("div", { class: "muted" }, "(QR library failed to load)"));
      return;
    }
    const qr = qrcode(0, "M"); // type=auto, errorCorrect=M
    qr.addData(text);
    qr.make();
    // createSvgTag(cellSize, margin)
    const cell = Math.max(2, Math.floor(size / qr.getModuleCount()));
    mount.innerHTML = qr.createSvgTag({ cellSize: cell, margin: 2 });
    const svg = mount.querySelector("svg");
    if (svg) {
      svg.setAttribute("width", size);
      svg.setAttribute("height", size);
      svg.style.display = "block";
    }
  }

  // Download the QR as SVG file (simple, no canvas conversion needed).
  function downloadQR(text, filename) {
    if (typeof qrcode !== "function") return;
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const svg = qr.createSvgTag({ cellSize: 8, margin: 4 });
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "token.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // QR payload — JSON makes admin scanning richer if extended later.
  function qrPayload(order) {
    return JSON.stringify({
      t: order.tokenId,
      o: order.id,
      u: order.userId,
      s: order.slot,
      v: 1,
    });
  }

  // Apply expiry: any active order past slot+grace becomes 'expired'.
  // Returns the number of orders flipped — caller can toast on change.
  function expireStale() {
    const settings = Store.get("settings", {});
    const grace = (settings.expiryGraceMin || 30) * 60 * 1000;
    const orders = Store.get("orders", []);
    const now = Date.now();
    let changed = 0;
    orders.forEach((o) => {
      if (o.status === "collected" || o.status === "expired" || o.status === "cancelled") return;
      const expireAt = (o.slotEndTs || o.expiresAt) + grace;
      if (now > expireAt) {
        o.status = "expired";
        o.expiredAt = now;
        changed++;
        // Notify the student so it shows up in their bell.
        global.CE.UI.Notif.add(o.userId, `Token ${o.tokenId} expired (not collected).`);
      }
    });
    if (changed) Store.set("orders", orders);
    return changed;
  }

  const statusLabel = {
    pending: "Pending",
    preparing: "Preparing",
    ready: "Ready",
    collected: "Collected",
    expired: "Expired",
    cancelled: "Cancelled",
  };
  const statusBadgeClass = {
    pending: "warn",
    preparing: "warn",
    ready: "ok",
    collected: "",
    expired: "danger",
    cancelled: "danger",
  };

  global.CE.Tokens = {
    makeTokenId,
    renderQR,
    downloadQR,
    qrPayload,
    expireStale,
    statusLabel,
    statusBadgeClass,
  };
})(window);
