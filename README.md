<div align="center">

# 📗 Bloc Books

**A customised, fully offline build of [Frappe Books](https://github.com/frappe/books), tuned for small retail and wholesale shops: credit control, payment verification, cash handling and keyboard-first data entry.**

![Status](https://img.shields.io/badge/status-active%20fork-blue?style=flat-square)
![Vue](https://img.shields.io/badge/Vue-3-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?style=flat-square&logo=electron&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![License](https://img.shields.io/badge/license-AGPL--3.0-lightgrey?style=flat-square)

</div>

---

## About

Frappe Books is an open-source desktop accounting app (Electron, Vue 3, TypeScript, SQLite). This fork adapts it for a specific kind of user: a shop owner who sells on credit, takes payments by bank transfer and mobile wallet, and needs the books to work with no internet connection.

I removed the features that don't fit, simplified the rest, and added the controls these businesses ask for. The changes are about **30 focused commits across 240+ files**, each with tests where the logic is non-trivial.

> **Credit:** all of the base application belongs to the [Frappe Books](https://github.com/frappe/books) authors and contributors. This repository keeps the full upstream history and its AGPL-3.0 license.

## What I added

### 💳 Credit and payments
- **Customer credit limits:** over-limit invoices are flagged, and changing a limit needs admin approval
- **Payment verification:** every payment records a Transaction ID (TID), document date and account title, and **duplicate TIDs are blocked**
- **Payment promises and late-payer flags:** log when a customer promises to pay and flag repeat late payers
- **Payback-period** tracking
- **Invoice due dates** with overdue status, plus a **reminder panel** on the dashboard

### 🏪 Day-to-day shop operations
- **Cash-in-hand tracker** and **today's sales** on the dashboard
- **Cash-sale round-off** to the nearest whole rupee
- **Below-cost sales flagged in red**
- **Low-stock alerts** and space-bar item lookup
- **Same-day auto-grouping** of sales invoices
- **Expense entries**, **straight-line depreciation** and a **Drawings** account

### 🔐 Control and safety
- **Admin password gate** on restricted reports and on deletes
- **Database backup** from inside the app
- **Item-wise sales and profit reports**

### ⌨️ Keyboard-first entry
- `Tab` into the sidebar, arrows to move, `Enter` to open
- `Enter` moves to the next field, `Shift+Enter` saves, `Enter` confirms
- Full reference: [`docs/KEYBOARD_SHORTCUTS.md`](docs/KEYBOARD_SHORTCUTS.md)

### ✂️ What I removed or simplified
- Network features (telemetry, auto-updater, ERPNext sync), so the app is **100% offline**
- Sales quotes and leads, loyalty programs and multi-currency
- Multi-warehouse inventory, now a single warehouse

## Tests

New business rules ship with Mocha specs, for example:

`testCreditLimit` · `testAdminPassword` · `testPaymentVerification` · `testPaymentPromise` · `testPaybackDays` · `testInvoiceDueDate` · `testCashInHand` · `testCashRoundOff` · `testBelowCost` · `testExpense` · `testDepreciation`

```bash
yarn test
```

## Getting started

**Prerequisites:** Node.js 18+, Yarn 1.x, and the native build tools for `better-sqlite3` (Python 3 and a C++ toolchain).

```bash
git clone https://github.com/fast-na-ana/bloc-books.git
cd bloc-books
yarn install
yarn dev
```

Build an installer for your platform:

```bash
yarn build
```

## Architecture

Electron main process (server side) ↔ IPC ↔ Vue 3 renderer (client side). Business logic lives in TypeScript `models/`, document types are JSON `schemas/`, and persistence goes through Knex on SQLite. See [`META.md`](META.md) for the upstream architecture guide.

## License

[AGPL-3.0](LICENSE), inherited from Frappe Books.
