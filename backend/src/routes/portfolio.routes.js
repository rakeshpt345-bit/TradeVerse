import { Router } from 'express';
import * as portfolioController from '../controllers/portfolio.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', portfolioController.getPortfolio);
router.get('/holdings', portfolioController.getPortfolio);
router.get('/performance', portfolioController.getPerformance);

export default router;
