# CampusEats — College Canteen Token System

A vanilla-stack web app for pre-ordering meals at a college canteen. Students
book a pickup slot, pay (wallet / UPI / cash), and receive a unique QR token.
Canteen staff manage the queue, stock, prices, and see a small analytics
dashboard.

Built as an FEDF assignment (Problem 207) — **no frameworks, no build step**.
Pure HTML5 + CSS3 + ES6+ JavaScript. Data persists entirely in `localStorage`.

---

## Run it

You only need a browser. Pick whichever is convenient:

| How | Command / steps |
| --- | --- |
| **Double-click** | Open `index.html` in any modern browser. |
| **VS Code Live Server** | Right-click `index.html` → *Open with Live Server*. |
| **Python static server** | `python -m http.server 5500` then visit `http://localhost:5500/` |
| **Node static server** | `npx serve .` then open the printed URL. |

Modern Chrome, Edge, Firefox and Safari are all fine. No npm install, no build.

### Demo credentials

| Role | Roll / ID | PIN |
| --- | --- | --- |
| Student (primary) | `2520040121` (Section 14) | `1234` |
| Student (extra) | `2520040055` | `1234` |
| Canteen staff | `staff` | `admin1234` |

Use the role toggle on the sign-in page to switch between Student and Canteen staff.

> Want a clean slate? Click **Reset demo data** at the bottom of the sign-in page.

---

## File layout

```
campuseats-canteen/
├── index.html        Sign-in screen (role-aware, redirects after login)
├── app.html          Student shell — hash-routed views
├── admin.html        Admin shell  — hash-routed views
├── README.md
├── css/
│   ├── base.css           Reset, type, design tokens, utilities
│   ├── theme.css          Refectory palette (light + dark via [data-theme])
│   ├── components.css     Buttons, cards, badges, inputs, toast, modal…
│   └── layout.css         Page shells, header/nav, grids, responsive rules
└── js/
    ├── storage.js         localStorage wrapper + Money helpers (paise)
    ├── seed.js            First-run seed data + daily stock rollover
    ├── auth.js            Login / session / role guard
    ├── ui.js              Toast, modal, notif center, theme, DOM helpers
    ├── router.js          Tiny hash router (notFound fallback supports
    │                       pattern routes like /order/:id)
    ├── menu.js            Menu grid + filters + search + stock state
    ├── cart.js            Cart, slot picker, totals, live re-render
    ├── tokens.js          Token IDs, QR render/download, expiry sweep
    ├── wallet.js          Campus wallet (balance, top-up, deduct, history)
    ├── payment.js         Checkout: wallet / UPI mock / cash, places order
    ├── kitchen.js         Live queue board, rush indicator, wait estimate
    ├── orders.js          Student history, favorites, re-order, token view
    ├── admin.js           Admin orders table, status changes, menu editor
    └── analytics.js       Dashboard tiles + Chart.js charts
```

### Why a 3-file split?

Each role gets its own shell so its scripts and chrome stay isolated and grading
is easier. Inside `app.html` and `admin.html`, a small hash router swaps views.

---

## The 10 required modules — where they live

| # | Module | Files |
| --- | --- | --- |
| 1 | Auth & roles | `js/auth.js`, `index.html` |
| 2 | Menu display | `js/menu.js` |
| 3 | Dietary filter + search | `js/menu.js` (state + chips + search input) |
| 4 | Daily limit enforcement | `js/menu.js#stockState`, `js/cart.js#canAdd` |
| 5 | Cart + token booking | `js/cart.js`, `js/payment.js` |
| 6 | Payment mock | `js/payment.js` (wallet / UPI / cash flows) |
| 7 | QR token generation | `js/tokens.js` (qrcode-generator CDN) |
| 8 | Order history | `js/orders.js#renderHistory` |
| 9 | Notifications | `js/ui.js` (toast + Notif store + bell panel in `app.html`) |
| 10 | Admin panel + billing/analytics | `js/admin.js`, `js/analytics.js` |

---

## The 6 unique touches (all implemented)

1. **Live kitchen queue board** — dark "departures board" view at `#/kitchen`.
   Auto-refreshes every 5s.
2. **Campus wallet** — load funds, pay in one tap, auto-refund on cancel/expiry.
3. **Rush-hour indicator** — calm/medium/busy pill shown on the menu page and
   admin orders page based on active queue size.
4. **Favorites & quick re-order** — students can re-order any past order;
   out-of-stock items are silently skipped with a toast count.
5. **Token expiry** — tokens that aren't collected by slot-end + grace minutes
   are auto-flipped to *Expired* and the student is notified.
6. **Estimated wait time** — shown on the token detail card. Combines slot
   countdown with queue depth × avg prep time.

---

## How the daily-limit + token logic works

### Per-item daily caps

Each menu item has `dailyCap` and `soldToday`:
- `remaining = max(0, dailyCap - soldToday)`
- `stock-bar` colour: green → amber at ≤20% → red when 0
- `canAdd(item, qty)` blocks the cart from exceeding `remaining`
- On checkout, `soldToday += qty` per line item
- On cancel/expire, the order's quantities are **restocked** (added back to `soldToday`'s budget)

### Daily rollover

`Seed.rolloverIfNewDay()` checks `meta.lastResetDate` against today on every
page load. If it's a new day, every item's `soldToday` is reset to 0. Cheap and
deterministic — no scheduler required.

### Token IDs

Format: `TKN-YYYYMMDD-NNNN`, where `NNNN` is a monotonically incrementing
counter stored in `meta.tokenSeq`. Counter never resets across days so token IDs
remain globally unique within this browser. The QR encodes a JSON payload:

```json
{ "t": "TKN-20260611-0007", "o": "o_abc1234", "u": "u_student_main", "s": "12:45", "v": 1 }
```

This makes the QR rich enough that admin scanners could mark collected with
just the scan, though the current admin UI uses click-to-advance for simplicity.

### Token status state machine

```
pending → preparing → ready → collected
                    └──→ expired   (auto, if slotEnd + grace passes)
pending/preparing → cancelled       (student or admin can trigger)
```

`Tokens.expireStale()` is invoked on render of student/admin pages and every
60s. When a token expires or is cancelled, wallet payments are refunded and
stock counters are decremented back.

---

## Data model (everything in `localStorage`)

All keys are namespaced under `campuseats:*`.

```
campuseats:schema     { version: 1 }
campuseats:users      [{ id, name, roll, section, role, pin, walletPaise }]
campuseats:session    { userId, loginAt }
campuseats:menu       [{ id, name, desc, category, diet, pricePaise,
                         dailyCap, soldToday, available }]
campuseats:orders     [{ id, userId, tokenId, items, slot, slotDate,
                         slotStartTs, slotEndTs, totalPaise, subPaise,
                         servicePaise, payMethod, payStatus, status,
                         createdAt, preparingAt, readyAt, collectedAt,
                         expiredAt, cancelledAt }]
campuseats:tokens     { tokenId -> orderId }   index for O(1) scan
campuseats:notifs     [{ id, userId, text, ts, read }]
campuseats:favorites  { userId: [itemId, ...] }
campuseats:cart       { items:[{id, qty}], slot }   current draft
campuseats:settings   { theme, slotMinutes, canteenOpen, canteenClose,
                         expiryGraceMin, rushThresholds, avgPrepMin }
campuseats:meta       { lastResetDate, tokenSeq }
```

Money is stored as integer **paise** to avoid floating-point bugs.
`Money.fmt(50000)` renders `"₹500"`.

---

## Routes

### Student (`app.html`)
| Hash | View |
| --- | --- |
| `#/menu` | Menu grid, filters, search, rush indicator |
| `#/cart` | Cart, slot picker, checkout |
| `#/orders` | All my orders + tokens |
| `#/order/<id>` | Token detail with QR, summary, cancel |
| `#/favorites` | Saved favorites |
| `#/kitchen` | Live queue board |
| `#/wallet` | Wallet balance, top-up, activity |

### Admin (`admin.html`)
| Hash | View |
| --- | --- |
| `#/dashboard` | Revenue, orders, top items, charts |
| `#/orders` | All orders + status changes |
| `#/menu` | Edit prices, daily caps, availability |
| `#/kitchen` | Live queue board |

---

## Design notes

- **Palette — "Refectory"**: warm paper background (`#F4F1EA`), deep slate ink,
  canteen-green accent (`#2F6F4E`), burnt-copper used sparingly for badges.
  Veg/non-veg/egg use distinct accessible colours.
- **Type**: Inter for UI, Fraunces for display headings and tabular numbers.
- **Spacing**: 4px base scale via CSS custom properties.
- **Motion**: 120–180ms ease-out on hover/focus only. No entrance animations.
- **Dark mode**: toggle in the top bar; preference persisted in settings.

---

## CDN dependencies

| What | Why |
| --- | --- |
| Google Fonts (Inter + Fraunces) | Type system |
| `qrcode-generator@1.4.4` | Token QR rendering / download |
| `chart.js@4.4.1` | Admin dashboard charts |

If you're offline, the app still works — fonts fall back to system-ui, charts
silently no-op, QR shows a "library failed to load" message but the rest of
the flow is unaffected.

---

## Quick demo flow

1. Sign in as the student (`2520040121` / `1234`).
2. Browse the menu, filter to **Veg**, search "dosa", **Add to cart**.
3. Go to **Cart**, pick a pickup slot, hit **Proceed to payment**.
4. Pay with **Campus Wallet** (₹500 seeded). Get your QR token.
5. Sign out → sign in as **staff** (`staff` / `admin1234`).
6. **Orders** → click **Start prep** → **Mark ready** → **Collected**.
7. Switch back to the student → bell shows status notifications.
8. **Dashboard** → see revenue and top items update live.
