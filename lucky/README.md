# 💳 Mini Digital Wallet System

A full-stack mini digital wallet with a **Node.js/Express REST API** and a **React (Vite)** frontend.
Implements user auth (JWT), unique wallets, fund transactions, transaction history,
multi-currency support, fraud detection & daily limits, and API rate limiting.

## Project structure

```
lucky/
├── server/     # Express REST API + SQLite (better-sqlite3)
└── client/     # React (Vite) frontend
```

## Running

### 1. Backend
```bash
cd server
npm install
cp .env.example .env      # optional – sensible defaults are baked in
npm run dev               # http://localhost:4000
```

### 2. Frontend
```bash
cd client
npm install
npm run dev               # http://localhost:5173  (proxies /api -> :4000)
```

Test accounts (seeded during development): `alice@test.com` / `secret1`, `bob@test.com` / `secret1`.

---

## Requirement → Implementation map

### APIs

| # | Requirement | Endpoint | Code |
|---|-------------|----------|------|
| 1 | Register new user | `POST /api/auth/register` | `routes/auth.js` |
| 1 | Authenticate user (JWT) | `POST /api/auth/login` | `routes/auth.js`, `middleware/auth.js` (`signToken`) |
| 1 | Get authenticated user | `GET /api/auth/me` | `routes/auth.js` + `authRequired` |
| 2 | Unique wallet per user | auto-created on register; `wallets.user_id UNIQUE` | `db.js`, `routes/auth.js` |
| 2 | Check wallet balance | `GET /api/wallet/balance` | `routes/wallet.js` |
| 3 | Add funds | `POST /api/wallet/deposit` | `routes/wallet.js` |
| 3 | Transfer funds | `POST /api/wallet/transfer` | `routes/wallet.js` (atomic tx) |
| 3 | Withdraw funds | `POST /api/wallet/withdraw` | `routes/wallet.js` |
| 4 | Transaction history (credit/debit/timestamp) | `GET /api/wallet/transactions` | `routes/wallet.js`, `db.js` |

### Features

| # | Feature | How |
|---|---------|-----|
| 1 | Multi-currency: pick default currency | at register, or `PUT /api/wallet/currency` |
| 1 | Convert between currencies via exchange rates | `utils/currency.js` (`convert`, `RATES`) |
| 2 | Daily transaction limit ($10,000) | `services/fraud.js` `assessOutgoing()`, env `DAILY_TRANSACTION_LIMIT` |
| 2 | Detect suspicious activity | velocity check: N high-value debits in a short window |
| 3 | API rate limiting / throttling | `middleware/rateLimit.js` sliding window per user, `429` + `X-RateLimit-*` headers |

---

## API reference

All request/response bodies are JSON. Protected routes require `Authorization: Bearer <token>`.

### Auth
```
POST /api/auth/register   { name, email, password, currency? }  -> { user, token }
POST /api/auth/login      { email, password }                    -> { user, token }
GET  /api/auth/me                                                -> { user }
```

### Wallet
```
GET  /api/wallet/balance        -> { balance, currency, dailySpent, dailyLimit }
GET  /api/wallet/currencies     -> { currencies, rates }
PUT  /api/wallet/currency       { currency }                       -> { balance, currency }
POST /api/wallet/deposit        { amount, currency? }              -> { balance, currency, credited }
POST /api/wallet/withdraw       { amount, currency? }              -> { balance, currency, debited }
POST /api/wallet/transfer       { toEmail, amount, currency? }     -> { balance, currency, debited, to }
GET  /api/wallet/transactions   -> { transactions: [ { type, category, amount, currency, created_at, ... } ] }
```

## Configuration (`server/.env`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | 4000 | API port |
| `JWT_SECRET` | super-secret-change-me | JWT signing secret |
| `JWT_EXPIRES_IN` | 1d | token lifetime |
| `DAILY_TRANSACTION_LIMIT` | 10000 | max outgoing per day (wallet currency) |
| `SUSPICIOUS_AMOUNT` | 5000 | threshold for a "high-value" debit |
| `SUSPICIOUS_WINDOW_SECONDS` | 60 | velocity window |
| `SUSPICIOUS_COUNT` | 3 | allowed high-value debits within the window |
| `RATE_LIMIT_WINDOW_MS` | 60000 | rate-limit window |
| `RATE_LIMIT_MAX` | 60 | max requests per window per user |

## Tech notes
- **Storage:** SQLite via `better-sqlite3` (file `server/wallet.db`, auto-created).
- **Passwords:** hashed with `bcryptjs`.
- **Transfers** run inside a DB transaction so debit + credit are atomic.
- **Exchange rates** are a static table in `utils/currency.js` — swap in a live FX API by editing `RATES`/`convert`.
- **Rate limiter** is in-memory (per-process); use Redis for multi-instance deployments.
