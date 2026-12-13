import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { apiRouter } from "./routes/api.routes.js";

export const app = express();

if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

morgan.token("request-id", (req) => req.requestId ?? "-");
app.use(helmet());
app.use(cors());
app.use(requestIdMiddleware);
app.use(
  express.json({
    // Keep the original payload available for future webhook signature checks.
    verify(req, _res, buffer) {
      req.rawBody = buffer;
    },
  }),
);
app.use(morgan(":request-id :method :url :status :response-time ms"));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", apiRouter);
app.use(notFoundMiddleware);
app.use(errorMiddleware);
