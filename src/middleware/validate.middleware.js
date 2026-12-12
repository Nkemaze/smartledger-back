import { z } from "zod";
import { HttpError } from "../utils/http-error.js";

const targets = new Set(["body", "query", "params"]);

export function validate(schema, target = "body") {
  if (!targets.has(target)) {
    throw new TypeError(`Unsupported validation target: ${target}`);
  }

  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return next(new HttpError(400, "VALIDATION_ERROR", "Request validation failed.", details));
    }

    req.validated = { ...req.validated, [target]: result.data };
    return next();
  };
}
