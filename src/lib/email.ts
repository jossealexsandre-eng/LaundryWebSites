import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendTransactionalEmail(
  input: SendEmailInput
): Promise<{ deliveredVia: "smtp" | "local-file"; location: string }> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || "1025");
  const smtpFrom =
    process.env.SMTP_FROM?.trim() || "Cleanly Laundry <noreply@cleanly.local>";

  if (smtpHost) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS,
            }
          : undefined,
    });

    await transporter.sendMail({
      from: smtpFrom,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    return {
      deliveredVia: "smtp",
      location: `${smtpHost}:${smtpPort}`,
    };
  }

  // Safe local dev capture when SMTP is not configured
  const outDir = path.resolve(process.cwd(), ".tmp", "dev-emails");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const safeRecipient = input.to.replaceAll(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = path.join(outDir, `${stamp}-${safeRecipient}.txt`);
  const payload = [
    `To: ${input.to}`,
    `From: ${smtpFrom}`,
    `Subject: ${input.subject}`,
    `Date: ${new Date().toISOString()}`,
    "---",
    input.text,
  ].join("\n");
  fs.writeFileSync(filePath, payload, "utf8");

  return {
    deliveredVia: "local-file",
    location: filePath,
  };
}
