import { ResendMailSender } from "./resend_mail_sender";
import { ConsoleMailSender } from "./console_mail_sender";

export interface MailSender {
  sendPasswordResetEmail(email: string, resetUrl: string): Promise<void>;
}

export function createMailSender(): MailSender {
  if (process.env.NODE_ENV === 'production') {
    return new ResendMailSender(process.env.RESEND_API_KEY!);
  }
  return new ConsoleMailSender();
}