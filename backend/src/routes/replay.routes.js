import { Router } from 'express';
import * as replayController from '../controllers/replay.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  createReplaySessionSchema,
  placeReplayOrderSchema,
  replaySeekSchema,
  replaySpeedSchema,
} from '../validators/replay.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/sessions', replayController.listSessions);
router.post(
  '/sessions',
  validate({ body: createReplaySessionSchema }),
  replayController.createSession
);
router.get('/sessions/:id', replayController.getSession);
router.post('/sessions/:id/play', replayController.playSession);
router.post('/sessions/:id/pause', replayController.pauseSession);
router.post('/sessions/:id/resume', replayController.resumeSession);
router.post('/sessions/:id/restart', replayController.restartSession);
router.post(
  '/sessions/:id/speed',
  validate({ body: replaySpeedSchema }),
  replayController.setSessionSpeed
);
router.post(
  '/sessions/:id/seek',
  validate({ body: replaySeekSchema }),
  replayController.seekSession
);
router.post('/sessions/:id/step', replayController.stepSession);
router.post(
  '/sessions/:id/orders',
  validate({ body: placeReplayOrderSchema }),
  replayController.placeOrder
);
router.patch('/sessions/:id/orders/:orderId/cancel', replayController.cancelOrder);

export default router;
