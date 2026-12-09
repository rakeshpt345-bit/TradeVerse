import { Router } from 'express';
import * as watchlistController from '../controllers/watchlist.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { watchlistItemSchema } from '../validators/order.validator.js';

const router = Router();

router.use(requireAuth);
router.get('/', watchlistController.getWatchlist);
router.post('/', validate({ body: watchlistItemSchema }), watchlistController.addToWatchlist);
router.delete('/:symbol', watchlistController.removeFromWatchlist);

export default router;
