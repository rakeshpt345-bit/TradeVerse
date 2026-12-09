process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'tradeverse_test_jwt_secret_key_2026_safe';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tradeverse_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.MARKET_DATA_PROVIDER = 'simulated';
process.env.MARKET_DATA_STALE_AFTER_MS = '30000';
process.env.VIRTUAL_INITIAL_BALANCE = '1000000';
process.env.VIRTUAL_TRADING_CHARGES_BPS = '0';
