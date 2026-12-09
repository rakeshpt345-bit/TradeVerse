import { Router } from 'express';
import * as walletController from '../controllers/wallet.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', walletController.getWallet);
router.post('/reset', walletController.resetWallet);
router.get('/transactions', walletController.getWalletTransactions);

export default router;
