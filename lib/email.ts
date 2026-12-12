import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "./db";

/**
 * Transactional email service.
 *
 * EMAIL_DRIVER=local (default) writes .eml files to `.data/outbox` and sends
 * nothing. EMAIL_DRIVER=ses sends through Amazon SES v2 using the task role.
 * The SES path has not been exercised against a real AWS account; see
 * docs/AWS.md.
 *
 * Templates stay here, separate from business logic. Callers pass a kind and
 * the values, never raw HTML from user input.
 */

export type EmailKind = "deadline" | "overdue" | "case" | "followup" | "package";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  kind: EmailKind;
};

const FROM = process.env.SES_FROM_ADDRESS || "notifications@settle.local";

function wrapHtml(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br />");
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#171618;line-height:1.6">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <p style="font-size:11px;letter-spacing:2px;color:#6f6c74">SETTLE</p>
    <div style="font-size:14px">${escaped}</div>
    <p style="margin-top:28px;font-size:11px;color:#6f6c74">
      This message was generated from records in your Settle workspace. It is not a legal notice.
    </p>
  </div></body></html>`;
}

export async function sendEmail(message: EmailMessage): Promise<{ sent: boolean; provider: string; id?: string }> {
  if (!message.to) return { sent: false, provider: "none" };

  if (process.env.EMAIL_DRIVER === "ses") {
    if (!process.env.SES_FROM_ADDRESS) {
      console.warn("[email] EMAIL_DRIVER=ses but SES_FROM_ADDRESS is not set; email skipped.");
      return { sent: false, provider: "ses" };
    }
    const { SESv2Client, SendEmailCommand } = await import("@aws-sdk/client-sesv2");
    const client = new SESv2Client({ region: process.env.AWS_REGION || process.env.COGNITO_REGION });
    const result = await client.send(
      new SendEmailCommand({
        FromEmailAddress: FROM,
        Destination: { ToAddresses: [message.to] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: message.text, Charset: "UTF-8" },
              Html: { Data: wrapHtml(message.text), Charset: "UTF-8" },
            },
          },
        },
      })
    );
    return { sent: true, provider: "ses", id: result.MessageId };
  }

  if (process.env.EMAIL_DRIVER === "local") {
    const dir = path.join(DATA_DIR, "outbox");
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${message.kind}.eml`);
    const body = [
      `From: ${FROM}`,
      `To: ${message.to}`,
      `Subject: ${message.subject}`,
      "Content-Type: text/plain; charset=utf-8",
      "",
      message.text,
      "",
    ].join("\r\n");
    await fs.writeFile(file, body, "utf8");
    return { sent: false, provider: "local" };
  }

  return { sent: false, provider: "off" };
}
