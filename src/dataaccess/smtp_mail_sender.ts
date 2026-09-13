import nodemailer, { Transporter } from "nodemailer";
import { MailSender } from "./mail_sender";

// 開発環境用（MailDev等のローカルSMTPキャッチャー宛に送信）
export class SmtpMailSender implements MailSender {
  private transporter: Transporter;

  constructor(host: string, port: number) {
    this.transporter = nodemailer.createTransport({ host, port, secure: false });
  }

  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: "no-reply@mind-map-application.local",
        to: email,
        subject: "パスワードリセットのご案内",
        text: `以下のURLからパスワードを再設定してください:\n${resetUrl}`,
      });
    } catch (error) {
      // 送信失敗はAPIレスポンスに反映しない（ADR0010）
      console.error(`Failed to send password reset email to: ${email}`, error);
    }
  }
}
