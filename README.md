# 🍱 CampusEats — College Canteen Token System

> **Skip the queue. Order ahead.**

CampusEats is a web app that lets students pre-order canteen meals from their phone,
pay however they like, and pick up their food with a unique **QR token** — no more
waiting in a lunch-rush line. Canteen staff get a live kitchen queue, stock & price
controls, and a small analytics dashboard.

**🔗 Live demo:** https://campuseasts-canteen.netlify.app

Built as an FEDF assignment (Problem 207) with **no frameworks and no build step** —
pure HTML5 + CSS3 + ES6 JavaScript, with all data persisted in the browser's
`localStorage`.

---

## 🧩 Tech Stack

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![localStorage](https://img.shields.io/badge/localStorage-4A4A4A?style=for-the-badge&logo=databricks&logoColor=white)
![Netlify](https://img.shields.io/badge/Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)
![No Build Step](https://img.shields.io/badge/No_Build_Step-2F6F4E?style=for-the-badge)

| Layer | Choice |
| --- | --- |
| **Markup** | Semantic HTML5 (3 role-specific shells) |
| **Styling** | Hand-written CSS3 with custom properties (design tokens), light/dark themes |
| **Logic** | Vanilla ES6+ JavaScript modules, namespaced under a single `CE` global |
| **Routing** | Tiny custom hash router (supports pattern routes like `/order/:id`) |
| **Storage** | `localStorage` — no server, no database, no backend |
| **Charts** | [Chart.js](https://www.chartjs.org/) 4.4.1 (CDN) for the admin dashboard |
| **QR codes** | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (CDN) |
| **Fonts** | Inter (UI) + Fraunces (display) via Google Fonts |
| **Hosting** | Netlify (static) |

---

## ❗ The Problem It Solves

College canteens during lunch rush are chaos: long queues, students shouting orders
over a packed counter, fumbling for exact change, and food running out before you
reach the front. Staff have no way to smooth the load or see what's selling.

CampusEats fixes this by moving the order **ahead of time**:

- Students **pre-order and pay** from their phone and reserve a **15-minute pickup slot**.
- Each order becomes a **QR token** — just scan and collect, no queue.
- Multiple payment paths (**wallet / UPI / cash / Pay Later**) remove the "no change" problem.
- **Per-item daily caps** stop overselling, and a **rush indicator** warns when the kitchen is busy.
- Staff run a **live queue board** and get **analytics** to manage stock, prices, and flow.

---

## ✨ Features

### 👨‍🎓 Student
- **Pre-order meals** — browse a 29-item Indian canteen menu across breakfast, lunch, snacks & drinks.
- **Dietary filters & search** — filter by Veg / Egg / Non-veg and search by name.
- **Smart cart** — pick a pickup slot, see live totals, blocked from exceeding daily stock.
- **💳 Campus Wallet** — load funds once (preset or custom top-up via mock UPI) and pay in one tap. Auto-refunds on cancel/expiry; balance never expires.
- **🕒 Pay Later** — short on balance? Add small orders (under ₹50) to your tab and settle within **3 days**. Miss the window and the account **locks** until you clear the debt.
- **📱 QR token pickup** — every order generates a unique scannable QR token you can view and download.
- **Order history & re-order** — see all past orders/tokens and one-tap re-order favorites (out-of-stock items skipped automatically).
- **⭐ Favorites** — save go-to meals for quick access.
- **Live kitchen board** — a "departures board" view of the current queue, auto-refreshing.
- **Estimated wait time** — combines slot countdown with queue depth × average prep time.
- **🔔 Notifications** — toasts + a bell panel keep you posted as your order moves through the kitchen.

### 🧑‍🍳 Canteen Staff (Admin Panel)
- **📊 Analytics dashboard** — revenue, order counts, top-selling items, and Chart.js charts.
- **Orders management** — full orders table with one-click status advance: *pending → preparing → ready → collected*, plus cancel.
- **Menu editor** — edit prices, daily caps, and item availability on the fly.
- **Live kitchen queue** — shared queue board with a calm / medium / busy **rush indicator**.

### 🔧 System
- **Role-aware auth** — single sign-in, routes students and staff to separate shells.
- **Per-item daily limits** with colour-coded stock bars and automatic daily rollover.
- **Token lifecycle** — auto-expiry of uncollected tokens past their slot + grace period, with refunds and stock restock.
- **Light/Dark mode** — toggle persisted in settings.
- **Reset demo data** — one click wipes and re-seeds the browser.

---

## 📁 Folder Structure

```
campuseats-canteen/
├── index.html        Landing + sign-in screen (role-aware, redirects after login)
├── app.html          Student shell — hash-routed views
├── admin.html        Admin shell  — hash-routed views
├── README.md
├── css/
│   ├── base.css           Reset, type, design tokens, utilities
│   ├── theme.css          "Refectory" palette (light + dark via [data-theme])
│   ├── components.css     Buttons, cards, badges, inputs, toast, modal…
│   └── layout.css         Page shells, header/nav, grids, responsive rules
└── js/
    ├── storage.js         localStorage wrapper + Money helpers (paise)
    ├── seed.js            First-run seed data + daily stock rollover
    ├── auth.js            Login / session / role guard
    ├── ui.js              Toast, modal, notification center, theme, DOM helpers
    ├── router.js          Tiny hash router (supports /order/:id pattern routes)
    ├── menu.js            Menu grid + filters + search + stock state
    ├── cart.js            Cart, slot picker, totals, live re-render
    ├── tokens.js          Token IDs, QR render/download, expiry sweep
    ├── wallet.js          Campus wallet (balance, top-up, deduct, history)
    ├── paylater.js        Pay Later micro-credit: eligibility, debt, lock + banners
    ├── payment.js         Checkout: wallet / UPI / cash / Pay Later, places order
    ├── kitchen.js         Live queue board, rush indicator, wait estimate
    ├── orders.js          Student history, favorites, re-order, token view
    ├── admin.js           Admin orders table, status changes, menu editor
    └── analytics.js       Dashboard tiles + Chart.js charts
```

Each role gets its own shell (`index` / `app` / `admin`) so its scripts and chrome
stay isolated; inside the student and admin shells, a small hash router swaps views.

---

## 🚀 Run It Locally

You only need a browser — there's nothing to install or build. Pick whichever is convenient:

| How | Command / steps |
| --- | --- |
| **Double-click** | Open `index.html` in any modern browser. |
| **VS Code Live Server** | Right-click `index.html` → *Open with Live Server*. |
| **Python static server** | `python -m http.server 5500` then visit `http://localhost:5500/` |
| **Node static server** | `npx serve .` then open the printed URL. |

Modern Chrome, Edge, Firefox and Safari are all supported. Offline? The app still
works — fonts fall back to system-ui, charts no-op, and the QR card shows a
"library failed to load" message while the rest of the flow keeps working.

---

## 🔑 Demo Login Credentials

| Role | Roll / ID | PIN |
| --- | --- | --- |
| **Student** (primary) | `2520040121` | `1234` |
| **Student** (extra) | `2520040055` | `1234` |
| **Canteen staff** | `staff` | `admin1234` |

Use the **role toggle** on the sign-in page to switch between *Student* and
*Canteen staff*. The primary student starts with a **₹500 wallet balance**.

> Want a clean slate? Click **Reset demo data** at the bottom of the sign-in page.

---

## 🎬 Quick Demo Flow

1. Sign in as the student (`2520040121` / `1234`).
2. Browse the menu, filter to **Veg**, search "dosa", **Add to cart**.
3. Go to **Cart**, pick a pickup slot, hit **Proceed to payment**.
4. Pay with **Campus Wallet** (or try **Pay Later** on a sub-₹50 order). Get your QR token.
5. Sign out → sign in as **staff** (`staff` / `admin1234`).
6. **Orders** → click **Start prep** → **Mark ready** → **Collected**.
7. Switch back to the student → the bell shows status notifications.
8. **Dashboard** → watch revenue and top items update live.

---

## 📝 Notes

- Money is stored as integer **paise** throughout to avoid floating-point bugs (`Money.fmt(50000)` → `₹500`).
- All state is namespaced under `campuseats:*` keys in `localStorage` — clearing site data resets everything.
- Token IDs follow the format `TKN-YYYYMMDD-NNNN` and stay unique within the browser.

---

*Built with vanilla HTML, CSS & JavaScript — no frameworks, no build step.*
