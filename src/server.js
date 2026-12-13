import "dotenv/config";
import { app } from "./app.js";
import { scheduleDailySalesSummary } from "./jobs/daily-sales-summary.job.js";
import { startEmailOutboxWorker } from "./jobs/email-outbox.job.js";

const port = Number(process.env.PORT ?? 4001);

app.listen(port, () => {
  console.info(`SmartLedger JavaScript API running on http://localhost:${port}`);
  scheduleDailySalesSummary();
  startEmailOutboxWorker();
});
