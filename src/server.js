import "dotenv/config";
import { app } from "./app.js";
import { scheduleDailySalesSummary } from "./jobs/daily-sales-summary.job.js";
import { startEmailOutboxWorker } from "./jobs/email-outbox.job.js";
import { verifyEmailSmtp } from "./services/email.service.js";

const port = Number(process.env.PORT ?? 4001);

app.listen(port, () => {
  console.info(`SmartLedger JavaScript API running on http://localhost:${port}`);
  scheduleDailySalesSummary();
  startEmailOutboxWorker();

  if (process.env.NODE_ENV === "production" && process.env.SIGNUP_VERIFICATION_REQUIRED !== "false") {
    void verifyEmailSmtp()
      .then(() => console.info("SMTP verification delivery is configured and reachable."))
      .catch((error) => console.error("Production SMTP startup validation failed: %s", error?.code ?? "SMTP_CONNECTION_FAILED"));
  }
});
