import { profileEnd } from "node:console";
import { ResendMailSender } from "./resend_mail_sender";
import { SesMailSender } from "./ses_mail_sender";
import { SmtpMailSender } from "./smtp_mail_sender";

export interface MailSender {
  sendPasswordResetEmail(email: string, resetUrl: string): Promise<void>;
}

export function createMailSender(): MailSender {
  if (process.env.NODE_ENV === 'production') {
    const region = process.env.AWS_REGION;
    const fromEmail = process.env.SES_FROM_EMAIL;
    if (!region || !fromEmail) {
      throw new Error('AWS_REGION and SES_FROM_EMAIL are required in production');
    }
    return new SesMailSender(region, fromEmail);
  }
  return new SmtpMailSender(
    process.env.SMTP_HOST || 'localhost',
    Number(process.env.SMTP_PORT) || 1025,
  );
}