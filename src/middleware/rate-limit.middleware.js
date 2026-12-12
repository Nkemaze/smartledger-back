import { rateLimit } from "express-rate-limit";

function createRateLimiter({ limit, windowMs }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(_req, res) {
      return res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." },
      });
    },
  });
}

export const authAttemptLimiter = createRateLimiter({ limit: 30, windowMs: 15 * 60 * 1000 });
export const verificationRequestLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 });
