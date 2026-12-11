import * as replayService from '../market-data/replay/replaySessionService.js';
import {
  emitReplayStatus,
  emitReplayTick,
} from '../sockets/market.socket.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listSessions = asyncHandler(async (req, res) => {
  const data = await replayService.listReplayPresetsAndSessions(req.user._id);
  return res.status(200).json({
    ...data,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_SAMPLE',
    timestamp: new Date().toISOString(),
  });
});

export const createSession = asyncHandler(async (req, res) => {
  const data = await replayService.createReplaySession(req.user._id, req.body);
  return res.status(201).json({
    ...data,
    timestamp: new Date().toISOString(),
  });
});

export const getSession = asyncHandler(async (req, res) => {
  const data = await replayService.getReplaySessionDetails(req.user._id, req.params.id);
  return res.status(200).json({
    ...data,
    timestamp: new Date().toISOString(),
  });
});

export const playSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'PLAY');
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const pauseSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'PAUSE');
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const resumeSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'RESUME');
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const restartSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'RESTART');
  emitReplayStatus(req.user._id, data.session);
  emitReplayTick(req.user._id, data);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const setSessionSpeed = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'SPEED', {
    speed: req.body.speed,
  });
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const seekSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'SEEK', {
    index: req.body.index,
  });
  emitReplayTick(req.user._id, data);
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const stepSession = asyncHandler(async (req, res) => {
  const data = await replayService.updateReplayPlayback(req.user._id, req.params.id, 'STEP');
  emitReplayTick(req.user._id, data);
  emitReplayStatus(req.user._id, data.session);
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});

export const placeOrder = asyncHandler(async (req, res) => {
  const data = await replayService.placeReplayOrder(req.user._id, req.params.id, req.body);
  return res.status(201).json({ ...data, timestamp: new Date().toISOString() });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const data = await replayService.cancelReplayOrder(
    req.user._id,
    req.params.id,
    req.params.orderId
  );
  return res.status(200).json({ ...data, timestamp: new Date().toISOString() });
});
