import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";
import { env } from "@/lib/env";

let client: Resend | null = null;

function resend(): Resend | null {
  const key = env.resendKey();
  if (!key) return null;
  if (!client) client = new Resend(key);
  return client;
}

/**
 * Праща имейл; никога не хвърля — грешките се логват, за да не спират плащане/webhook.
 * Без верифициран домейн в Resend имейли получава само собственикът (CONTACT_EMAIL);
 * писмата до клиенти се пропускат, освен ако EMAIL_TO_CUSTOMERS=true.
 */
export async function sendEmail(opts: { to: string | string[]; subject: string; react: ReactElement; replyTo?: string }) {
  const r = resend();
  const owner = env.contactEmail().toLowerCase();
  if (!owner) {
    console.warn(`[email] пропуснат (няма CONTACT_EMAIL): ${opts.subject}`);
    return;
  }
  const requested = (Array.isArray(opts.to) ? opts.to : [opts.to]).map((a) => a.trim()).filter(Boolean);
  const to = requested.filter((addr) => env.emailToCustomers() || addr.toLowerCase() === owner);
  if (!r) {
    console.warn(`[email] пропуснат (няма RESEND_API_KEY): ${opts.subject}`);
    return;
  }
  if (!to.length) {
    console.warn(`[email] пропуснат (получателят не е CONTACT_EMAIL и EMAIL_TO_CUSTOMERS≠true): ${opts.subject} → ${requested.join(", ")}`);
    return;
  }
  try {
    const { data, error } = await r.emails.send({
      from: env.emailFrom(),
      to,
      subject: opts.subject,
      react: opts.react,
      replyTo: opts.replyTo,
    });
    if (error) console.error(`[email] Resend грешка (${opts.subject} → ${to.join(", ")}):`, error.message);
    else console.info(`[email] изпратен ${data?.id ?? "?"} (${opts.subject} → ${to.join(", ")})`);
  } catch (e) {
    console.error(`[email] ${opts.subject}:`, e);
  }
}

export function adminEmail(): string {
  return env.contactEmail();
}
