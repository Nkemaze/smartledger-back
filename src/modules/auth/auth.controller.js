import { asyncHandler } from "../../utils/async-handler.js";
import * as authService from "./auth.service.js";
import { recordEmailBounce } from "../../services/email-bounce.service.js";

export const signup = asyncHandler(async (req, res) => {
  const result = await authService.signup(req.validated.body);
  return res.status(201).json({ success: true, data: result });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.validated.body);
  return res.json({ success: true, data: result });
});

export const requestVerification = asyncHandler(async (req, res) => {
  const result = await authService.requestVerification(req.validated.body, req.ip);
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

// Expose the signed email bounce webhook through the auth API controller.
export const emailBounceWebhook = asyncHandler(async (req, res) => {
  const data = await recordEmailBounce(req.rawBody, req.get("x-email-signature"), req.body);
  return res.json({ success: true, data });
});
