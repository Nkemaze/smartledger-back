export function signupVerificationTemplate(code) {
  const safeCode = String(code).replace(/[^0-9]/g, "").slice(0, 6);
  const text = [
    "Verify your SmartLedger account",
    "",
    `Your verification code is ${safeCode}.`,
    "It expires in 10 minutes.",
    "Do not share this code with anyone.",
    "If you did not request this, you can ignore this email.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#172033">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px">
      <tr><td align="center">
        <table role="presentation" width="480" cellspacing="0" cellpadding="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:12px;padding:32px">
          <tr><td>
            <h1 style="margin:0 0 20px;font-size:24px;color:#1f2937">Verify your SmartLedger account</h1>
            <p style="margin:0 0 20px;font-size:15px;line-height:1.6">Use the verification code below to complete your signup.</p>
            <div style="margin:24px 0;padding:18px;background:#eef6ff;border:1px solid #cfe3ff;border-radius:8px;text-align:center">
              <span style="font-size:34px;font-weight:700;letter-spacing:8px;color:#173b65">${safeCode}</span>
            </div>
            <p style="margin:0 0 8px;font-size:14px"><strong>Expires in 10 minutes.</strong></p>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b">Do not share this code with anyone. If you did not request it, ignore this email.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  return {
    subject: "Your SmartLedger verification code",
    text,
    html,
  };
}
