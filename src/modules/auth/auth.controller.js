import { asyncHandler } from "../../utils/async-handler.js";
import * as authService from "./auth.service.js";

export const signup = asyncHandler(async (req, res) => {
  const result = await authService.signup(req.validated.body);
  return res.status(201).json({ success: true, data: result });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.validated.body);
  return res.json({ success: true, data: result });
});

export const requestVerification = asyncHandler(async (req, res) => {
  const result = await authService.requestVerification(req.validated.body);
  return res.json({ success: true, data: result });
});

export const requestOtp = asyncHandler(async (req, res) => {
  const data = await authService.requestOtp(req.validated.body.phone);
  return res.json({ success: true, data });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const data = authService.verifyPhoneOtp(req.validated.body.phone, req.validated.body.code);
  return res.json({ success: true, data });
});

export function verificationChannels(_req, res) {
  return res.json({ success: true, data: authService.verificationChannels() });
}
