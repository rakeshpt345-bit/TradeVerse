# TradeVerse Backend — Indian Stock Market Paper Trading API

> **Learn. Trade. Grow.**  
> **Virtual Trading – No Real Money.** TradeVerse is an educational Indian stock market paper-trading platform where every newly registered user receives **₹10,00,000** in virtual starting capital. There are no real-money deposits, withdrawals, payouts, or live exchange orders.

---

## Main Features

- **Authentication & Security**: JWT bearer auth, `bcrypt` password hashing, Zod request validation, Helmet headers, CORS allowlist, NoSQL operator sanitization, and rate limiting.
- **Virtual Wallet (Integer Paise Precision)**: Atomic ₹10,00,000 starting capital granted once upon registration, fund reservation for pending `BUY` limit orders, immutable transaction ledger, and atomic account reset.
- **Atomic Trading & Limit Order Engine**: MongoDB replica-set transactions for `MARKET` and `LIMIT` (`BUY` & `SELL`) orders, weighted average cost basis, proportional partial sells, realized & unrealized P&L, share reservations, concurrency-safe background limit matching, and idempotency keys.
- **Exchange-Specific Holdings & Watchlists**: `RELIANCE:NSE` and `RELIANCE:BSE` are tracked independently across holdings, orders, and watchlists.
- **Provider-Independent Market Data**: `SimulatedMarketProvider` seeded with NSE & BSE Indian equity listings, indices (`SENSEX`, `NIFTY 50`), OHLCV candlesticks, stale-quote safety checks, and an `AuthorizedMarketProvider` adapter interface for future licensed data feeds.
- **Real-Time Socket.IO**: Compatible `market:price_update`, `market:index_update`, `market:subscribe`, `market:unsubscribe`, and private authenticated `order:updated` / `portfolio:updated` events.

---

## Tech Stack

- **Runtime**: Node.js (ES Modules) + Express.js
- **Database**: MongoDB (Replica Set / MongoDB Atlas) + Mongoose
- **Auth & Security**: `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors`, `express-rate-limit`
- **Real-Time**: Socket.IO
- **Testing**: Vitest + Supertest (against a local MongoDB replica set)

---

## Project Structure

```text
backend/
  src/
    config/         # database.js, environment.js, cors.js
    controllers/    # Thin HTTP controllers
    jobs/           # marketSimulation.job.js, limitOrder.job.js
    middleware/     # auth, error, validation, rateLimit
    models/         # User, Wallet, Stock, Order, Holding, Transaction, Watchlist
    providers/
      marketData/   # MarketDataProvider, SimulatedMarketProvider, AuthorizedMarketProvider
    routes/         # Express route modules
    scripts/        # seedStocks.js
    services/       # Core business logic & MongoDB transactions
    sockets/        # Socket.IO server & room handlers
    utils/          # Integer-paise money, calculations, ApiError, logger
    validators/     # Zod input schemas
    app.js
    server.js
  tests/            # Vitest + Supertest integration & concurrency tests
  API_CONTRACT.md   # Exact frontend-to-backend request/response mapping
  .env.example
  package.json
```

---

## Prerequisites

- **Node.js** `>= 20`
- **MongoDB Atlas** (recommended for production) or **Local MongoDB 7/8 running as a Replica Set** (required for multi-document ACID transactions).

---

## Installation & Environment Configuration

```bash
cd backend
npm install
cp .env.example .env
```

Configure `backend/.env`:

| Variable | Description | Example / Default |
|---|---|---|
| `PORT` | HTTP & Socket.IO server port | `5000` |
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `MONGODB_URI` | MongoDB Replica Set / Atlas connection string | `mongodb://127.0.0.1:27017/tradeverse?replicaSet=rs0` |
| `JWT_SECRET` | Secret key (minimum 16 chars; use 32+ chars in prod) | *(required)* |
| `JWT_EXPIRES_IN` | JWT expiration | `7d` |
| `CLIENT_URL` | Allowed CORS frontend origin(s), comma-separated | `http://localhost:5173` |
| `MARKET_DATA_PROVIDER` | `simulated` \| `authorized` | `simulated` |
| `MARKET_DATA_API_KEY` | Reserved for future licensed data feed | `""` |
| `MARKET_DATA_STALE_AFTER_MS` | Max quote age before blocking execution | `30000` |
| `SIMULATION_INTERVAL_MS` | Simulated market tick & limit-match interval | `5000` |
| `VIRTUAL_INITIAL_BALANCE` | Starting virtual balance in INR | `1000000` |
| `VIRTUAL_TRADING_CHARGES_BPS` | Simulated fee rate in basis points (`0` = ₹0) | `0` |

### MongoDB Atlas / Local Replica Set Setup

Multi-document financial transactions require a MongoDB replica set:
- **MongoDB Atlas**: Create an M0/M10+ cluster (Atlas clusters are replica sets by default), add your IP to Network Access, and paste the `mongodb+srv://...` connection string into `MONGODB_URI`.
- **Local MongoDB Replica Set**:
  ```bash
  mongod --port 27017 --dbpath ./mongo-data --replSet rs0 --bind_ip 127.0.0.1
  mongosh --eval "rs.initiate()"
  ```

---

## Local Development & Frontend Integration

1. Seed the NSE & BSE simulated stock universe:
   ```bash
   npm run seed
   ```
2. Start the backend server:
   ```bash
   npm run dev
   ```
3. In `frontend/.env`, switch the existing React frontend to backend mode:
   ```env
   VITE_API_URL=http://localhost:5000/api
   VITE_SOCKET_URL=http://localhost:5000
   VITE_USE_MOCK_DATA=false
   ```
4. Start the frontend (`cd ../frontend && npm run dev`) and visit `http://localhost:5173`.

---

## API Endpoints & Socket.IO Events

See [API_CONTRACT.md](./API_CONTRACT.md) for complete request/response schemas.

- **Auth & Profile**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`, `GET /api/users/profile`, `PUT /api/users/profile`
- **Wallet**: `GET /api/wallet`, `POST /api/wallet/reset`, `GET /api/wallet/transactions`, `GET /api/transactions`
- **Market Data**: `GET /api/market/indices`, `GET /api/market/stocks`, `GET /api/market/stocks/:symbol`, `GET /api/market/stocks/:symbol/candles`
- **Orders & Trading**: `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/cancel`
- **Portfolio**: `GET /api/portfolio`, `GET /api/portfolio/holdings`, `GET /api/portfolio/performance`
- **Watchlist**: `GET /api/watchlist`, `POST /api/watchlist`, `DELETE /api/watchlist/:symbol`
- **Socket.IO**:
  - Client emits: `market:subscribe` (`{ symbol }`), `market:unsubscribe` (`{ symbol }`)
  - Server emits (public): `market:price_update`, `market:index_update`
  - Server emits (authenticated user room): `order:updated`, `portfolio:updated`

---

## Virtual Trading Rules & Market Data Notice

- Every newly registered user starts with **₹10,00,000** (`100000000` paise) virtual balance.
- No real-money deposits, withdrawals, payouts, or payment gateways exist.
- All prices and indices under `MARKET_DATA_PROVIDER=simulated` are **SIMULATED** for educational practice and are never claimed as live NSE/BSE feeds.
- `POST /api/wallet/reset` atomically restores available balance to ₹10,00,000, clears holdings/orders, releases reservations, and logs an immutable `RESET` ledger entry.

---

## Testing & Linting

```bash
npm test
npm run lint
```

`npm test` starts a temporary single-node MongoDB replica set (`mongod --replSet rs0`), runs all 6 Vitest + Supertest suites (`auth`, `wallet`, `order`, `portfolio`, `market`, `watchlist`), and cleans up the temporary database directory on exit.

---

## Deployment Instructions

1. Provision a MongoDB Atlas cluster and Node.js host (Render, Railway, Fly.io, AWS ECS/EC2).
2. Set `NODE_ENV=production`, a strong 32+ character `JWT_SECRET`, `MONGODB_URI`, and `CLIENT_URL` pointing to your deployed frontend domain.
3. Run `npm install --omit=dev && npm run seed && npm start`.

---

## Known Limitations

- `AuthorizedMarketProvider` is a clean interface adapter ready for licensed exchange/brokerage feeds and returns `501` until external API credentials and mapping are supplied.
- Socket.IO `order:updated` and `portfolio:updated` private events require the client to pass `auth: { token }` on Socket.IO handshake; the existing frontend `socketService.js` connects publicly for market ticks and updates order/portfolio state directly from REST responses.
- Logout invalidates tokens via `User.tokenVersion` (requiring a lightweight user lookup on each authenticated request rather than a Redis blocklist).
