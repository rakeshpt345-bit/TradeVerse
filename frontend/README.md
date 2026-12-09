# TradeVerse — Indian Stock Market Paper Trading Platform (Frontend)

> **Learn. Trade. Grow.**  
> **Virtual Trading – No Real Money.** TradeVerse is an educational Indian stock market paper trading platform where every newly registered user starts with **₹10,00,000 in virtual capital**. There are no real-money deposits, withdrawals, or payouts.

## Tech Stack

- **React 19** + **Vite** (JavaScript)
- **Tailwind CSS** (Dark navy default + Light theme persisted in `localStorage`)
- **Redux Toolkit** (Auth, Virtual Wallet, Market Data, Portfolio, Orders & Transactions, Watchlist)
- **React Router DOM** (Protected routes + `/login` and `/register`)
- **Axios** (Backend API integration layer)
- **Socket.IO Client** (Prepared for future authorized market-price streams)
- **TradingView Lightweight Charts v5** (Interactive OHLC candlestick & volume charts)
- **Recharts** (Index sparklines, portfolio equity curve, holdings allocation)
- **Lucide React** (Icons)

## Key Architecture & Paper Trading Rules

- **Authentication (`authSlice.js`, `authService.js`, `AuthPage.jsx`, `ProtectedRoute.jsx`)**:
  - Defaults to logged out; protected routes redirect to `/login`.
  - Input validation for login and registration; passwords are never stored in `localStorage`.
  - Standalone mode is clearly labeled as **Standalone Demo Mode (Local Simulation)** with no fake JWT tokens.
- **Virtual Wallet (`walletSlice.js`, `money.js`, `storage.js`)**:
  - Fresh accounts start with `₹10,00,000` available virtual cash, `₹0` reserved balance, `₹0` invested amount, `₹0` realized P&L, empty holdings, and empty orders/transactions.
  - All monetary math uses integer-paise arithmetic (`toPaise` / `fromPaise`) to avoid floating-point drift.
- **Exchange-Aware Portfolio (`portfolioSlice.js`, `usePortfolioMetrics.js`)**:
  - Composite holding keys (`SYMBOL:EXCHANGE`, e.g. `RELIANCE:NSE` vs `RELIANCE:BSE`) keep NSE and BSE positions separate.
  - Weighted average buying price, available vs. reserved shares, unrealized P&L, and realized P&L are derived consistently across Dashboard and Portfolio views.
- **Simulated Trading Engine (`tradingEngine.js`, `ordersSlice.js`)**:
  - Supports **Market** and **Limit** `BUY`/`SELL` orders with `PENDING`, `EXECUTED`, `CANCELLED`, and `REJECTED` statuses.
  - Pending `BUY` limit orders reserve funds; pending `SELL` limit orders reserve shares.
  - Cancelling pending orders releases reservations; simulated price updates reevaluate pending limit orders and execute eligible ones once.

## Environment Configuration

Copy `.env.example` to `.env`:

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_USE_MOCK_DATA=true
```

Set `VITE_USE_MOCK_DATA=false` when connecting to your Node.js + Express backend.

## Installation, Testing & Running

```bash
cd frontend
npm install
npm test
npm run lint
npm run build
npm run dev
```
