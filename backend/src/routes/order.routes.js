import { Router } from 'express';
import * as orderController from '../controllers/order.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { placeOrderSchema } from '../validators/order.validator.js';

const router = Router();

router.use(requireAuth);
router.post('/', validate({ body: placeOrderSchema }), orderController.placeOrder);
router.get('/', orderController.getOrders);
router.get('/:id', orderController.getOrderById);
router.patch('/:id/cancel', orderController.cancelOrder);

export default router;
