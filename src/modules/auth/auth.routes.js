import { Router } from "express";
import { validate } from "../../middleware/validate.middleware.js";
import { authAttemptLimiter, verificationRequestLimiter } from "../../middleware/rate-limit.middleware.js";
import * as authController from "./auth.controller.js";
import { loginSchema, otpRequestSchema, otpVerifySchema, requestVerificationSchema, signUpSchema } from "./auth.validation.js";

export const authRouter = Router();

authRouter.post("/signup", authAttemptLimiter, validate(signUpSchema), authController.signup);
authRouter.post("/login", authAttemptLimiter, validate(loginSchema), authController.login);
authRouter.post("/verification/request", verificationRequestLimiter, validate(requestVerificationSchema), authController.requestVerification);
authRouter.post("/otp/request", verificationRequestLimiter, validate(otpRequestSchema), authController.requestOtp);
authRouter.post("/otp/verify", validate(otpVerifySchema), authController.verifyOtp);
authRouter.get("/verification/channels", authController.verificationChannels);
authRouter.post("/email/bounces", authController.emailBounceWebhook);
