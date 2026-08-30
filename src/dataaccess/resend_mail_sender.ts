// 本番環境用

import { MailSender } from "./mail_sender";

export class ResendMailSender implements MailSender {
  constructor(private apiKey: string) { };
  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
    // TODO 実際にメール送信する処理を実装する
    console.log(`Password reset email sent to: ${email}`);
    console.log(`Reset URL: ${resetUrl}`);
  }
}