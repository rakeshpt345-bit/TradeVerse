# TradeVerse — Indian Stock Market Paper Trading Platform

> **Learn. Trade. Grow.**  
> **Virtual Trading – No Real Money.** TradeVerse is an educational Indian stock market (NSE & BSE) paper-trading platform where every newly registered user receives **₹10,00,000** in virtual starting capital. There are **no real-money deposits, withdrawals, payouts, or real stock exchange orders**.

---

## Project Structure

```text
TradeVerse/
├── frontend/          # React 19 + Vite + Tailwind CSS + Redux Toolkit web app
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
├── backend/           # Node.js + Express + Mongoose + Socket.IO API server
│   ├── src/
│   ├── tests/
│   ├── package.json
│   ├── .env.example
│   └── API_CONTRACT.md
├── .gitignore
├── package.json       # Optional root helper scripts
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- **MongoDB Atlas** or a local **MongoDB Replica Set** (`rs0`) for running the backend with ACID transactions

---

## Independent Setup & Running

### 1. Backend Setup (`TradeVerse/backend`)

```bash
cd backend
npm ci
cp .env.example .env
```

Edit `backend/.env` with your MongoDB Replica Set / Atlas URI and a strong `JWT_SECRET` (at least 16 characters; 32+ recommended in production):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/tradeverse?replicaSet=rs0
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
MARKET_DATA_PROVIDER=simulated
VIRTUAL_INITIAL_BALANCE=1000000
```

Seed the simulated NSE & BSE stock listings and start the server:

```bash
npm run seed
npm run dev
```

Backend verification commands:

```bash
npm test
npm run lint
```

### 2. Frontend Setup (`TradeVerse/frontend`)

```bash
cd frontend
npm ci
cp .env.example .env
```

In `frontend/.env`:
- Set `VITE_USE_MOCK_DATA=false` to connect to the running TradeVerse backend (`VITE_API_URL=http://localhost:5000/api`, `VITE_SOCKET_URL=http://localhost:5000`).
- Keep `VITE_USE_MOCK_DATA=true` to run in standalone educational demo mode without a backend server.

Start the frontend development server:

```bash
npm run dev
```

Frontend verification commands:

```bash
npm test
npm run lint
npm run build
```

---

## Optional Root Convenience Scripts

From inside `TradeVerse/`:

```bash
npm run install:all
npm run test:all
npm run lint:all
npm run build:frontend
```

---

## GitHub Repository Setup

From inside `TradeVerse/`:

```bash
git init
git add .
git commit -m "Initialize unified TradeVerse monorepo"
git branch -M main
git remote add origin https://github.com/<your-username>/TradeVerse.git
git push -u origin main
```

---

## Virtual Trading Rules

- Starting virtual balance: **₹10,00,000** per newly registered user (granted once).
- Strictly paper trading: no deposits, withdrawals, payouts, or live exchange execution.
- NSE and BSE positions (e.g., `RELIANCE:NSE` vs `RELIANCE:BSE`) are tracked separately across 60 synthetic stocks plus `NIFTY 50`, `SENSEX`, and `BANKNIFTY`.
- All stock, index, Historical Replay, Rolling 30-Day-Offset Simulation (`SIMULATION_OFFSET_DAYS=30`), and Black-Scholes Synthetic Options data are labeled `SYNTHETIC DATA` / `SIMULATED MARKET` / `SYNTHETIC OPTIONS DATA` and are strictly for educational simulation (`EXCHANGE_DATA_ENABLED=false`).
- Options trading supports buying `CE`/`PE` and closing long positions only (naked short selling is blocked).
