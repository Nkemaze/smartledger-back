import "dotenv/config";
import { verifyEmailSmtp } from "../src/services/email.service.js";

try {
  const result = await verifyEmailSmtp();
  console.info(`SMTP connection/authentication succeeded (${result.host}:${result.port}, secure=${result.secure}). No email was sent.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
