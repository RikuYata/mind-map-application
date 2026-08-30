import { MailSender } from "./mail_sender";

// 開発環境用
export class ConsoleMailSender implements MailSender {
  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
    console.log(`Password reset email sent to: ${email}`);
    console.log(`Reset URL: ${resetUrl}`);
  }
}