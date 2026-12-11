# TradeVerse Backend API & Socket.IO Contract

This document maps every API call and Socket.IO event used by `frontend/` (`VITE_USE_MOCK_DATA=false`) to its exact backend route, request payload, response shape, and auth requirements.

Base URL: `http://localhost:5000/api` (`VITE_API_URL`)  
Socket URL: `http://localhost:5000` (`VITE_SOCKET_URL`)

---

## 1. Error Envelope & HTTP Status Codes

All error responses follow:
```json
{
  "success": false,
  "message": "Human-readable error message",
  "code": "ERROR_CODE"
}
```
Status codes: `400` (validation error), `401` (unauthenticated), `403` (forbidden), `404` (not found), `409` (conflict), `422` (business rule violation), `429` (rate limited), `500` (internal server error).

---

## 2. Authentication & User Profile

| Frontend Caller | Method & Route | Auth | Request Body | Response Shape |
|---|---|---|---|---|
| `authService.register` | `POST /api/auth/register` | Public | `{ name, email, password, experienceLevel? }` | `{ user: { id, name, initials, email, experienceLevel, joinedDate, preferredExchange, defaultOrderType, notificationsEnabled }, token }` (`201`) |
| `authService.login` | `POST /api/auth/login` | Public | `{ email, password }` | `{ user, token }` (`200`) |
| `authService.logout` | `POST /api/auth/logout` | Bearer JWT | — | `{ success: true, message }` (`200`) |
| Profile / Session check | `GET /api/auth/me` | Bearer JWT | — | `{ user }` (`200`) |
| `authService.updateProfile` | `PUT /api/auth/profile` | Bearer JWT | `{ name?, experienceLevel?, preferredExchange?, defaultOrderType?, notificationsEnabled? }` | `{ user }` (`200`) |
| Compatible User Profile | `GET /api/users/profile` | Bearer JWT | — | `{ user }` (`200`) |
| Compatible User Profile | `PUT /api/users/profile` | Bearer JWT | `{ name?, experienceLevel?, preferredExchange?, defaultOrderType?, notificationsEnabled? }` | `{ user }` (`200`) |

Notes:
- `authService.js` expects `res.user` and `res.token` on login/register, and `res.user` on profile update.
- Passwords are never returned or logged. Registration grants exactly ₹10,00,000 (`100000000` paise) once in a MongoDB transaction.
- Logout increments `tokenVersion` on the `User` document so previously issued bearer JWTs are invalidated server-side immediately.

---

## 3. Virtual Wallet & Transactions

| Frontend Caller | Method & Route | Auth | Request Body | Response Shape |
|---|---|---|---|---|
| `walletService.getWallet` | `GET /api/wallet` | Bearer JWT | — | `{ wallet: { initialBalance, availableBalance, reservedBalance, investedAmount, realizedPnL, currency, capitalGranted }, source: "SIMULATED", timestamp }` |
| `walletService.resetVirtualWallet` | `POST /api/wallet/reset` | Bearer JWT | — | `{ wallet, holdings: [], orders: [], transactions: [], source: "SIMULATED", timestamp }` |
| Wallet Transactions | `GET /api/wallet/transactions` | Bearer JWT | — | `{ transactions: [...], source: "SIMULATED", timestamp }` |
| `orderService.getTransactions` | `GET /api/transactions` | Bearer JWT | — | `{ transactions: [...], source: "SIMULATED", timestamp }` |

Notes:
- Monetary values are stored internally as integer paise (`1 INR = 100 paise`) and serialized as INR numbers in API responses.
- `realizedPnL` (exact camelCase spelling) is required by `walletSlice.js`.

---

## 4. Market Data

| Frontend Caller | Method & Route | Auth | Query Params | Response Shape |
|---|---|---|---|---|
| `marketService.getIndices` | `GET /api/market/indices` | Public | — | `{ indices: [{ id, name, exchange, value, change, changePercent, open, high, low, prevClose, sparkline }], source: "SIMULATED", timestamp }` |
| `marketService.getIndexDetails` | `GET /api/market/indices/:indexId` | Public | — | `{ index: { id, name, exchange, value, change, changePercent, open, high, low, prevClose, candles }, source: "SIMULATED", timestamp }` (`404 INDEX_NOT_FOUND` for unknown index) |
| `marketService.getIndexCandles` | `GET /api/market/indices/:indexId/candles` | Public | `timeframe=1m\|5m\|15m\|1h\|1D\|1W\|1M\|3M\|6M\|1Y\|5Y` | `{ candles: [{ time, open, high, low, close, volume }], source: "SIMULATED", timestamp }` |
| `marketService.getStocks` | `GET /api/market/stocks` | Public | `exchange=ALL\|NSE\|BSE`, `query`, `sector` | `{ stocks: [{ symbol, name, sector, exchanges, defaultExchange, price, prices: { NSE, BSE }, change, changePercent, open, high, low, prevClose, volume, marketCap, peRatio, badgeBg, shortCode, marketStatus, dataSource, lastUpdated }], source: "SIMULATED", timestamp }` |
| `marketService.getStockDetails` | `GET /api/market/stocks/:symbol` | Public | `exchange=NSE\|BSE` | `{ stock: { ..., activeExchange, price, prices, candles }, source: "SIMULATED", timestamp }` (`404 STOCK_NOT_FOUND` for unknown symbol) |
| `marketService.getCandles` | `GET /api/market/stocks/:symbol/candles` | Public | `timeframe=1m\|5m\|15m\|1h\|1D\|1W\|1M\|3M\|1Y`, `exchange=NSE\|BSE` | `{ candles: [{ time, open, high, low, close, volume }], source: "SIMULATED", timestamp }` |

Notes:
- `CandlestickChart.jsx` requires `time` as Unix epoch seconds (integer), sorted ascending.
- Unknown stock symbols must return HTTP `404` (`code: "STOCK_NOT_FOUND"`); never fall back to another stock.

---

## 5. Orders & Trading Engine

| Frontend Caller | Method & Route | Auth | Request / Params | Response Shape |
|---|---|---|---|---|
| `orderService.placeOrder` | `POST /api/orders` | Bearer JWT | `{ symbol, exchange, side, orderType, quantity, limitPrice? }` | `201`: `{ order, wallet, holdings, orders, transactions, source: "SIMULATED", timestamp }` |
| `orderService.getOrders` | `GET /api/orders` | Bearer JWT | — | `{ orders: [...], transactions: [...], source: "SIMULATED", timestamp }` |
| Order Detail | `GET /api/orders/:id` | Bearer JWT | `:id` | `{ order, source: "SIMULATED", timestamp }` |
| `orderService.cancelOrder` | `PATCH /api/orders/:id/cancel` | Bearer JWT | `:id` | `{ order, wallet, holdings, orders, transactions, source: "SIMULATED", timestamp }` |

Business error response (`422`) when business rule rejects an order (e.g. insufficient virtual balance or insufficient shares):
```json
{
  "success": false,
  "message": "Insufficient virtual balance...",
  "code": "INSUFFICIENT_BALANCE",
  "order": { "id": "...", "status": "REJECTED", "rejectionReason": "..." },
  "orders": [...]
}
```

---

## 6. Portfolio & Analytics

| Frontend Caller | Method & Route | Auth | Query Params | Response Shape |
|---|---|---|---|---|
| `portfolioService.getHoldings` | `GET /api/portfolio` | Bearer JWT | — | `{ holdings: [{ key, symbol, exchange, name, quantity, reservedQuantity, avgPrice, currentPrice, invested, currentValue, unrealizedPnL, unrealizedPnLPercent, realizedPnL, sector, badgeBg, shortCode }], summary, source: "SIMULATED", timestamp }` |
| Holdings Alias | `GET /api/portfolio/holdings` | Bearer JWT | — | Same as `/api/portfolio` |
| `portfolioService.getPerformance` | `GET /api/portfolio/performance` | Bearer JWT | `range=1W\|1M\|3M\|6M\|1Y\|ALL` | `{ series: [{ label, value, growth }], range, source: "SIMULATED", timestamp }` |

---

## 7. Watchlist

| Frontend Caller | Method & Route | Auth | Request / Params | Response Shape |
|---|---|---|---|---|
| `watchlistService.getWatchlist` | `GET /api/watchlist` | Bearer JWT | — | `{ items: [{ key, symbol, exchange }], source: "SIMULATED", timestamp }` |
| `watchlistService.addItem` | `POST /api/watchlist` | Bearer JWT | `{ symbol, exchange }` | `{ item, items: [...], source: "SIMULATED", timestamp }` |
| `watchlistService.removeItem` | `DELETE /api/watchlist/:symbol` | Bearer JWT | `?exchange=NSE\|BSE` | `{ symbol, exchange, items: [...], source: "SIMULATED", timestamp }` |

---

## 8. Socket.IO Real-Time Events

- **Client -> Server**:
  - `market:subscribe` with `{ symbol }` (public, validated)
  - `market:unsubscribe` with `{ symbol }`
- **Server -> Client (Public)**:
  - `market:price_update`: `{ symbol, exchange, price, change, changePercent, source: "SIMULATED", timestamp }`
  - `market:index_update`: `{ id, symbol, value, change, changePercent, source: "SIMULATED", timestamp }`
- **Server -> Authenticated Owner Room (`user:<userId>`)**:
  - `order:updated`: `{ order }`
  - `portfolio:updated`: `{ wallet, holdings }`

## Chart Annotations (`/api/annotations`)
- `GET /api/annotations/:symbol` (Auth): Returns `{ symbol, drawings, levels, updatedAt }` scoped strictly to the authenticated user.
- `PUT /api/annotations/:symbol` (Auth): Validates `{ drawings, levels }` and persists chart drawings and support/resistance/entry/stop-loss/target levels for the authenticated user and stock symbol.
- `DELETE /api/annotations/:symbol` (Auth): Clears all saved drawings and levels for the authenticated user and stock symbol.

## Market Clock, Eligibility, Historical Replay, Rolling Simulation & Synthetic Options (Extensions)

### Market Simulation Clock & Data Governance
- `GET /api/market/clock` (Public): Returns centralized `Asia/Kolkata` simulation clock state (`timezone`, `sessionStartIst`, `sessionEndIst`, `paused`, `speed`, `tickCount`, `marketStatus`, `isRealExchangeStatus: false`, `simulationTimestamp`).
- `POST /api/market/clock/pause` / `resume` (Auth): Pauses or resumes the centralized simulation clock.
- `POST /api/market/clock/speed` (Auth): Body `{ speed: 1|2|5|10 }`.
- `GET /api/market/eligibility` (Public): Evaluates licensed exchange data eligibility (`allowed: false`, `EXCHANGE_DATA_ENABLED=false`, `EXCHANGE_DATA_LICENSE_STATUS=not_approved`).
- Supports `30m` candle timeframe on `GET /api/market/stocks/:symbol/candles?timeframe=30m` and `GET /api/market/indices/:indexId/candles?timeframe=30m` alongside `1m, 5m, 15m, 1h, 1D, 1W, 1M, 3M, 1Y` (and `6M, 5Y` for indices).
- Indices include `SENSEX` (BSE), `NIFTY50` (NSE), and `BANKNIFTY` (NSE). Equities seed 60 synthetic stocks across NSE & BSE (120 listings).

### Historical Market Replay (`/api/replay`, Auth Required, User-Isolated)
- `GET /api/replay/sessions`: Lists preset sample sessions and user's saved `ReplaySession` summaries.
- `POST /api/replay/sessions`: Body `{ symbol, exchange?, timeframe?, totalCandles?, speed? }` -> initializes an isolated `₹10,00,000` replay wallet (`candles.length === 1`, zero future candle exposure).
- `GET /api/replay/sessions/:id`: Returns `{ session, candles, currentCandle, orders, futureCandlesExposed: false }`.
- `POST /api/replay/sessions/:id/play|pause|resume|restart|step`: Controls playback or resets replay clock & replay wallet back to `₹10,00,000` (without modifying normal portfolio).
- `POST /api/replay/sessions/:id/speed`: Body `{ speed: 1|2|5|10 }`.
- `POST /api/replay/sessions/:id/seek`: Body `{ index }`.
- `POST /api/replay/sessions/:id/orders`: Places `MARKET` or `LIMIT` replay order using ONLY current candle close price (`candles[currentIndex]`).
- `PATCH /api/replay/sessions/:id/orders/:orderId/cancel`: Cancels pending replay order and releases replay reserved balance.

### Rolling 30-Day-Offset Sample Simulation (`/api/rolling`)
- `GET /api/rolling/status` (Public): Returns `offsetDays: 30`, `referenceTimestamp`, `simulatedTimestamp`, and explicit synthetic timeline disclaimer.
- `GET /api/rolling/quotes?query=&exchange=&limit=` (Public): Returns simulated 30D-shifted quotes and indices (`NIFTY50`, `SENSEX`, `BANKNIFTY`).
- `GET /api/rolling/candles/:symbol?timeframe=&exchange=` (Public): Returns shifted deterministic OHLC bars.
- `POST /api/rolling/pause|resume|step` (Auth): Controls rolling timeline progression.

### Synthetic Options Chain & Virtual Long Options Trading (`/api/options` & `/api/option-orders`)
- `GET /api/options/underlyings` (Public): Lists supported option underlyings (`NIFTY50`, `BANKNIFTY`, `SENSEX`) with spot prices, lot sizes, strike intervals, exchanges (`NSE`/`BSE`), and synthetic metadata.
- `GET /api/options/expiries?underlying=NIFTY50|BANKNIFTY|SENSEX` (Public): Returns active configurable expiry dates for the requested underlying.
- `GET /api/options/chain?underlying=NIFTY50|BANKNIFTY|SENSEX&expiry=YYYY-MM-DD&replaySessionId=...`: Returns model-generated Black-Scholes options chain (`ltp`, `bid`, `ask`, `change`, `changePercent`, `iv`, `openInterest`, `volume`, `delta`, `gamma`, `theta`, `vega`, `ITM/OTM/ATM`, `sourceType: "SYNTHETIC_MODEL"`).
- `GET /api/options/quote?contractSymbol=...` (or `?underlying=&expiryDate=&strikePrice=&optionType=`): Returns canonical single-contract quote consistent with order execution and chain pricing.
- `GET /api/options/positions?status=PENDING|HISTORY|ALL` / `GET /api/options/orders` / `GET /api/option-orders` (Auth): Returns `{ wallet, openPositions, closedPositions, positions, orders, pendingOrders, orderHistory, summary }` with executable exit valuation at `Bid`.
- `POST /api/options/orders` / `POST /api/option-orders` (Auth): Body `{ underlying, expiryDate, strikePrice, optionType: 'CE'|'PE', side: 'BUY'|'SELL', orderType: 'MARKET'|'LIMIT'|'STOP_LOSS'|'STOP_LIMIT'|'TARGET', quantity? / lots?, limitPrice?, triggerPrice?, idempotencyKey? }`. BUY executes at Ask; SELL (close long) executes at Bid; pending BUY LIMIT strictly matches when `Ask <= limitPrice`, SELL LIMIT/TARGET when `Bid >= price`, STOP_LOSS/STOP_LIMIT triggers when `Bid <= triggerPrice`. Naked short option selling is rejected (`422 NO_SHORT_OPTIONS_ALLOWED`).
- `POST /api/options/positions/:id/exit` (Auth): Closes full or partial open long position quantity (`{ quantity?, orderType?: 'MARKET'|'LIMIT', limitPrice?, idempotencyKey? }`).
- `PATCH /api/options/orders/:id` (Auth): Modifies `quantity`, `limitPrice`, or `triggerPrice` on `PENDING`, `TRIGGERED`, or `PARTIALLY_FILLED` orders, adjusting wallet or position reservations safely.
- `PATCH /api/options/orders/:id/cancel` / `PATCH /api/option-orders/:id/cancel` (Auth): Atomically cancels pending/triggered option order and releases reserved wallet balance or reserved contracts.

### Socket.IO Extended Rooms & Events
- Client subscribe/control: `options:subscribe { underlying }`, `options:unsubscribe { underlying }`, `rolling:subscribe`, `rolling:unsubscribe`, `replay:start|pause|resume|restart { sessionId }` (auth-verified).
- Server public broadcasts: `market:quote`, `market:candle`, `market:index-update` (alongside `market:price_update` & `market:index_update`), `market:status`, `rolling:tick`, `rolling:status`, `options:update`.
- Server private owner-room broadcasts (`user:${userId}`): `options:order_updated`, `options:position_updated`, `replay:tick`, `replay:status`.
