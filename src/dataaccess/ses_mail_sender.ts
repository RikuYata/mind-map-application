import { Destination$, SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import { MailSender } from "./mail_sender";


export class SesMailSender implements MailSender {
  private client: SESv2Client;

  constructor(region: string, private fromEmail: string) {
    this.client = new SESv2Client({ region });
  }

  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
    try {
      await this.client.send(new SendEmailCommand({
        FromEmailAddress: this.fromEmail,
        Destination: { ToAddresses: [email] },
        Content: {
          Simple: {
            Subject: { Data: "パスワードリセットのご案内", Charset: "UTF-8" },
            Body: {
              Text: {
                Data: `以下のURLからパスワードを再設定してください:\n${resetUrl}`,
                Charset: "UTF-8",
              },
            },
          },
        },
      }));
    } catch (error) {
      // ADRに合わせ、送信失敗をAPI応答に反映させない
      console.error(
        "Password reset email delivery failed",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  }
}