import { HttpError } from "../utils/http-error.js";

export function notFoundMiddleware(req, _res, next) {
  next(new HttpError(404, "NOT_FOUND", `Route ${req.method} ${req.originalUrl} was not found.`));
}
