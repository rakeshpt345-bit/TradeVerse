import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body);
  return res.status(201).json(result);
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body);
  return res.status(200).json(result);
});

export const logout = asyncHandler(async (req, res) => {
  const result = await authService.logoutUser(req.user._id);
  return res.status(200).json({ success: true, ...result });
});

export const me = asyncHandler(async (req, res) => {
  const user = await authService.getUserProfile(req.user._id);
  return res.status(200).json({ user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateUserProfile(req.user._id, req.body);
  return res.status(200).json({ user });
});
