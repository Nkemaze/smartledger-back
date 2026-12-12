import { Prisma } from "@prisma/client";
import { HttpError } from "../utils/http-error.js";

export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let normalizedError = error;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      normalizedError = new HttpError(409, "CONFLICT", "A record with these details already exists.");
    } else if (error.code === "P2025") {
      normalizedError = new HttpError(404, "NOT_FOUND", "The requested record was not found.");
    } else if (error.code === "P2003") {
      normalizedError = new HttpError(409, "RECORD_IN_USE", "The record is referenced by other data and cannot be removed.");
    }
  } else if (error?.type === "entity.parse.failed") {
    normalizedError = new HttpError(400, "INVALID_JSON", "Request body must contain valid JSON.");
  }

  if (normalizedError instanceof HttpError) {
    const response = {
      success: false,
      error: {
        code: normalizedError.code,
        message: normalizedError.message,
      },
    };

    if (normalizedError.details !== undefined) {
      response.error.details = normalizedError.details;
    }
    if (req.requestId) {
      response.requestId = req.requestId;
    }

    return res.status(normalizedError.statusCode).json(response);
  }

  console.error("Unhandled API error", {
    requestId: req.requestId,
    message: error instanceof Error ? error.message : "Unknown error",
  });

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Something went wrong. Please try again.",
    },
    ...(req.requestId ? { requestId: req.requestId } : {}),
  });
}
