import { HttpError } from "../utils/http-error.js";

export function requirePlatformAdmin(req, _res, next) {
  if (!req.user) {
    return next(new HttpError(401, "UNAUTHORIZED", "Authentication is required."));
  }
  if (!req.user.platformAdmin || req.user.role !== "SUPERADMIN") {
    return next(new HttpError(403, "PLATFORM_ADMIN_REQUIRED", "Platform admin access is required."));
  }
  return next();
}
